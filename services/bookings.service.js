import { Booking } from "../models/Booking.js";
import { Availability } from "../models/Availability.js";
import { Service } from "../models/Service.js";
import {
  splitAmounts,
  createEscrowIntent,
  capture,
  refund,
} from "./payments.service.js";
import { refundPercent } from "../utils/policy.js";
import { createMeetEvent } from "./meet.service.js";
import { User } from "../models/User.js";
import { bus, EVENTS } from "../utils/events.js";

/**
 * Return overlapping bookings for a counselor in [startISO, endISO)
 */
export async function findOverlaps(counselorId, startISO, endISO) {
  const start = new Date(startISO);
  const end = new Date(endISO);
  return Booking.find({
    counselorId,
    status: { $in: ["pending", "confirmed"] },
    $or: [{ start: { $lt: end }, end: { $gt: start } }],
  })
    .select("_id start end")
    .lean();
}

/**
 * List bookings for current user (student or counselor)
 */
export async function listMyBookings(userId, role) {
  const filter =
    role === "counselor" ? { counselorId: userId } : { studentId: userId };
  return Booking.find(filter).sort({ start: -1 }).limit(100).lean();
}

/**
 * Create a booking:
 * - Validates time + overlap
 * - Computes price and creates escrow intent (requires_capture)
 * - Commits booking quickly
 * - Triggers Google Meet event + emails asynchronously (non-blocking)
 */
export async function createBooking({
  studentId,
  counselorId,
  serviceId,
  start,
  end,
  timezone,
}) {
  // --- Validate times
  const startDt = new Date(start);
  const endDt = new Date(end);
  if (
    !(startDt instanceof Date && !isNaN(startDt)) ||
    !(endDt instanceof Date && !isNaN(endDt))
  ) {
    throw { status: 400, code: "BAD_REQUEST", message: "Invalid dates" };
  }
  if (endDt <= startDt) {
    throw { status: 400, code: "BAD_REQUEST", message: "Invalid time range" };
  }

  // --- Prevent overlap
  const overlaps = await findOverlaps(counselorId, start, end);
  if (overlaps.length) {
    throw {
      status: 409,
      code: "TIME_UNAVAILABLE",
      message: "Selected slot is unavailable",
    };
  }

  // --- Resolve service + compute price
  const svc = await Service.findById(serviceId)
    .select("basePrice counselorId")
    .lean();
  if (!svc) throw { status: 404, code: "NOT_FOUND", message: "Service not found" };
  if (String(svc.counselorId) !== String(counselorId)) {
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "Service not owned by counselor",
    };
  }

  const durationMin = Math.max(15, Math.round((endDt - startDt) / 60000));
  const hours = durationMin / 60;
  const amountCents = Math.max(100, Math.round(svc.basePrice * 100 * hours));

  const { applicationFee, counselorPayoutAmount } = splitAmounts(amountCents);
  const intent = await createEscrowIntent({
    amountCents,
    currency: "usd",
  });

  // (Optional) Fetch availability doc to return for client context
  const av = await Availability.findOne({ counselorId }).lean();

  // --- Commit booking quickly (status=confirmed, payment requires_capture)
  const booking = await Booking.create({
    studentId,
    counselorId,
    serviceId,
    start: startDt,
    end: endDt,
    timezone,
    status: "confirmed",
    payment: {
      provider: intent.provider,
      providerRef: intent.providerRef,
      amount: amountCents,
      currency: "usd",
      applicationFee,
      counselorPayoutAmount,
      status: "requires_capture",
    },
  });

  // --- Side effects: Google Meet + Emails (non-blocking)
  // Use queueMicrotask to avoid delaying the response
  queueMicrotask(async () => {
    try {
      const [student, counselor] = await Promise.all([
        User.findById(studentId).select("firstName email").lean(),
        User.findById(counselorId).select("firstName email").lean(),
      ]);

      // Create Google Meet event (noop placeholder if not configured)
      const meet = await createMeetEvent({
        hostEmail: counselor?.email,
        topic: `Ektaa Session: ${student?.firstName || "Student"} A- ${counselor?.firstName || "Counselor"}`,
        startTimeISO: startDt.toISOString(),
        durationMin,
        timezone: timezone || "UTC",
      });

      // Persist meeting fields if available
      if (meet?.join_url) {
        await Booking.updateOne(
          { _id: booking._id },
          {
            $set: {
              meetingProvider: "google_meet",
              meetingJoinUrl: meet.join_url || null,
              meetingEventId: meet.id || null,
              calendarOrganizerEmail: meet.organizer || null,
            },
          }
        );
      }

      // Emit booking confirmed (subscribers handle notifications)
      bus.emit(EVENTS.BOOKING_CONFIRMED, { bookingId: booking._id.toString() });
    } catch (err) {
      // Never crash the main flow; just log
      console.error("postBooking side-effects error:", err?.message || err);
    }
  });

  // --- Response
  return {
    booking: booking.toObject(),
    clientSecret: intent.clientSecret,
    availability: av || null,
  };
}

/**
 * Complete a booking (captures payment)
 */
export async function completeBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw { status: 404, code: "NOT_FOUND" };
  if (booking.status !== "confirmed") throw { status: 400, code: "BAD_STATE" };

  const cap = await capture({
    provider: booking.payment.provider,
    providerRef: booking.payment.providerRef,
  });

  booking.payment.status =
    cap.status === "succeeded" ? "succeeded" : booking.payment.status;
  booking.status = "completed";

  await booking.save();

  // Notify both parties that payment was captured
  queueMicrotask(() => bus.emit(EVENTS.PAYMENT_CAPTURED, { bookingId: booking._id.toString() }));

  return booking.toObject();
}

/**
 * Cancel a booking (applies refund policy)
 */
export async function cancelBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw { status: 404, code: "NOT_FOUND" };
  if (booking.status === "canceled") return booking.toObject();

  const now = new Date();
  const pct = refundPercent(now, booking.start);
  let refunded = null;

  if (pct > 0) {
    const amount = Math.round((booking.payment.amount * pct) / 100);
    const out = await refund({
      provider: booking.payment.provider,
      providerRef: booking.payment.providerRef,
      amountCents: amount,
    });
    refunded = out.status;
    if (out.status === "succeeded" || out.status === "refunded") {
      booking.payment.status = "refunded";
    }
  }

  booking.status = "canceled";
  await booking.save();

  // Notify both parties with refund details
  queueMicrotask(() =>
    bus.emit(EVENTS.BOOKING_CANCELED, {
      bookingId: booking._id.toString(),
      refundPercent: pct,
    })
  );

  return { ...booking.toObject(), refund: { percent: pct, status: refunded } };
}