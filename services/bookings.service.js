/* eslint-disable no-undef */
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
import { createMeetEventForCounselor } from "../services/meet.service.js";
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
  
  return Booking.find(filter)
    .populate('counselorId', 'firstName lastName fullName avatarUrl hourlyRate ratingAvg ratingCount subjects degree bio') 
    .populate('studentId', 'firstName lastName fullName email')
    .select('start end status payment meetingJoinUrl createdAt') 
    .sort({ start: -1 })
    .limit(100)
    .lean();
}


/**
 * Create a booking:
 * - Validates time + overlap
 * - Computes price and creates escrow intent (requires_capture)
 * - Commits booking
 * - Tries to create Google Meet under counselor's calendar (sync)
 * - Triggers notifications
 */
export async function createBooking({
  studentId,
  counselorId,
  serviceId, // Optional now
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

  // --- Get counselor's hourly rate (MAIN CHANGE)
  const counselor = await User.findById(counselorId)
    .select("hourlyRate")
    .lean();
  
  if (!counselor) {
    throw { status: 404, code: "NOT_FOUND", message: "Counselor not found" };
  }

  if (!counselor.hourlyRate || counselor.hourlyRate <= 0) {
    throw { 
      status: 400, 
      code: "BAD_REQUEST", 
      message: "Counselor has not set their hourly rate" 
    };
  }

  const basePrice = counselor.hourlyRate;

  // --- If serviceId provided, validate it belongs to counselor
  let actualServiceId = serviceId;
  if (serviceId) {
    const svc = await Service.findById(serviceId)
      .select("counselorId")
      .lean();
    if (!svc) {
      throw { status: 404, code: "NOT_FOUND", message: "Service not found" };
    }
    if (String(svc.counselorId) !== String(counselorId)) {
      throw {
        status: 400,
        code: "BAD_REQUEST",
        message: "Service not owned by counselor",
      };
    }
    // Service validated, use counselor's hourly rate anyway
  }

  const durationMin = Math.max(15, Math.round((endDt - startDt) / 60000));
  const hours = durationMin / 60;
  const amountCents = Math.max(100, Math.round(basePrice * 100 * hours));

  const { applicationFee, counselorPayoutAmount } = splitAmounts(amountCents);
  const intent = await createEscrowIntent({
    amountCents,
    currency: "usd",
  });

  // Optional: availability snapshot for client
  const av = await Availability.findOne({ counselorId }).lean();

  // --- Commit booking
  const booking = await Booking.create({
    studentId,
    counselorId,
    serviceId: actualServiceId, // Can be null/undefined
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

  // --- Try to create Google Meet synchronously (does NOT break booking if it fails)
  try {
    const [student, counselor] = await Promise.all([
      User.findById(studentId).select("firstName email").lean(),
      User.findById(counselorId)
        .select("firstName email googleCalendar")
        .lean(),
    ]);

    const attendees = [student?.email, counselor?.email].filter(Boolean);

    const topic = `Ektaa Session: ${
      student?.firstName || "Student"
    } × ${counselor?.firstName || "Counselor"}`;

    const meet = await createMeetEventForCounselor({
      counselorId,
      topic,
      startTimeISO: startDt.toISOString(),
      durationMin,
      timezone: timezone || "UTC",
      attendees,
    });

    console.log(meet.join_url, "--------");
    

    if (meet?.join_url) {
      // UPDATE: Save meeting info and refresh the booking data
      const updatedBooking = await Booking.findByIdAndUpdate(
        booking._id,
        {
          meetingProvider: "google_meet",
          meetingJoinUrl: meet.join_url,
          meetingEventId: meet.id,
          calendarOrganizerEmail: meet.organizer || null,
        },
        { new: true } //  IMPORTANT: Return updated document
      ).lean();

      finalBooking = updatedBooking;

      bus.emit(EVENTS.MEETING_CREATED, {
        bookingId: booking._id.toString(),
        counselorId: counselorId.toString(),
        joinUrl: meet.join_url,
        startTime: startDt.toISOString(),
      });
    }
  }
  catch (err) {
    if (err?.code === "COUNSELOR_CALENDAR_NOT_CONNECTED") {
      console.warn(
        "Counselor calendar not connected; skipping Meet creation for booking",
        booking._id.toString()
      );
    } else {
      console.error("Meet creation error in createBooking:", {
        message: err?.message,
        code: err?.code,
        status: err?.status,
        details: err?.details,
      });
    }
    // We do NOT throw here – booking must stay successful
  }

  // --- Emit booking confirmed event (async)
  queueMicrotask(() =>
    bus.emit(EVENTS.BOOKING_CONFIRMED, {
      bookingId: booking._id.toString(),
    })
  );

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

  queueMicrotask(() =>
    bus.emit(EVENTS.PAYMENT_CAPTURED, { bookingId: booking._id.toString() })
  );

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

  queueMicrotask(() =>
    bus.emit(EVENTS.BOOKING_CANCELED, {
      bookingId: booking._id.toString(),
      refundPercent: pct,
    })
  );

  return { ...booking.toObject(), refund: { percent: pct, status: refunded } };
}

/**
 *  recreateBookingMeet meeting link for an existing booking
 */
export async function recreateBookingMeet({ bookingId, currentUser }) {
  const booking = await Booking.findById(bookingId).lean();
  if (!booking) {
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };
  }

  // Authorization: counselor, student, or admin only
  const uid = String(currentUser?._id || "");
  const isOwner =
    String(booking.counselorId) === uid ||
    String(booking.studentId) === uid ||
    currentUser?.role === "admin";

  if (!isOwner) {
    throw { status: 403, code: "FORBIDDEN", message: "FORBIDDEN" };
  }

  const start =
    booking.start instanceof Date ? booking.start : new Date(booking.start);
  const end = booking.end instanceof Date ? booking.end : new Date(booking.end);
  const durationMin = Math.max(15, Math.round((end - start) / 60000));

  // Fetch emails (minimal projection)
  const [student, counselor] = await Promise.all([
    User.findById(booking.studentId).select("email firstName").lean(),
    User.findById(booking.counselorId).select("email firstName").lean(),
  ]);

  const attendees = [student?.email, counselor?.email].filter(Boolean);

  const topic = `Ektaa Session: ${
    student?.firstName || "Student"
  } × ${counselor?.firstName || "Counselor"}`;

  let meet;
  try {
    meet = await createMeetEventForCounselor({
      counselorId: booking.counselorId,
      topic,
      startTimeISO: start.toISOString(),
      durationMin,
      timezone: booking.timezone || "UTC",
      attendees,
    });
  } catch (err) {
    if (err?.code === "COUNSELOR_CALENDAR_NOT_CONNECTED") {
      // For manual recreate we want to show error to caller
      throw {
        status: 400,
        code: "COUNSELOR_CALENDAR_NOT_CONNECTED",
        message:
          "Counselor has not connected their Google Calendar. Please connect it from the dashboard.",
      };
    }

    throw {
      status: 500,
      code: "MEET_CREATE_FAILED",
      message: err?.message || "Failed to create Meet",
    };
  }

  const update = {
    meetingProvider: "google_meet",
    meetingJoinUrl: meet.join_url,
    meetingEventId: meet.id,
    calendarOrganizerEmail: meet.organizer || null,
  };

  await Booking.findByIdAndUpdate(bookingId, { $set: update });

  const updated = { ...booking, ...update };

  return {
    booking: updated,
    meeting: meet,
  };
}
