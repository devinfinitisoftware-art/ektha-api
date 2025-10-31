import { Booking } from "../models/Booking.js";
import { Availability } from "../models/Availability.js";
import { Service } from "../models/Service.js"; // assume you added Service model
import { isOverlap } from "../utils/overlap.js";
import {
  splitAmounts,
  createEscrowIntent,
  capture,
  refund,
} from "./payments.service.js";
import { refundPercent } from "../utils/policy.js";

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

export async function listMyBookings(userId, role) {
  const filter =
    role === "counselor" ? { counselorId: userId } : { studentId: userId };
  return Booking.find(filter).sort({ start: -1 }).limit(100).lean();
}

export async function createBooking({
  studentId,
  counselorId,
  serviceId,
  start,
  end,
  timezone,
}) {
  // Basic sanity
  const startDt = new Date(start);
  const endDt = new Date(end);
  if (
    !(startDt instanceof Date && !isNaN(startDt)) ||
    !(endDt instanceof Date && !isNaN(endDt))
  )
    throw { status: 400, code: "BAD_REQUEST", message: "Invalid dates" };
  if (endDt <= startDt)
    throw { status: 400, code: "BAD_REQUEST", message: "Invalid time range" };

  // Check counselor has availability record (not mandatory, but good signal)
  const av = await Availability.findOne({ counselorId }).lean();

  // Prevent overlaps vs existing bookings
  const overlaps = await findOverlaps(counselorId, start, end);
  if (overlaps.length)
    throw {
      status: 409,
      code: "TIME_UNAVAILABLE",
      message: "Selected slot is unavailable",
    };

  // Price from Service (basePrice as USD/hour)
  const svc = await Service.findById(serviceId)
    .select("basePrice counselorId")
    .lean();
  if (!svc)
    throw { status: 404, code: "NOT_FOUND", message: "Service not found" };
  if (String(svc.counselorId) !== String(counselorId))
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "Service not owned by counselor",
    };

  const durationMin = Math.max(15, Math.round((endDt - startDt) / 60000));
  const hours = durationMin / 60;
  const amountCents = Math.max(100, Math.round(svc.basePrice * 100 * hours));

  const { applicationFee, counselorPayoutAmount } = splitAmounts(amountCents);
  const intent = await createEscrowIntent({
    amountCents: amountCents,
    currency: "usd",
  });

  const booking = await Booking.create({
    studentId,
    counselorId,
    serviceId,
    start: startDt,
    end: endDt,
    timezone,
    status: "confirmed", // confirmed after intent created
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

  return {
    booking: booking.toObject(),
    clientSecret: intent.clientSecret,
    availability: av || null,
  };
}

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
  return booking.toObject();
}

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
  return { ...booking.toObject(), refund: { percent: pct, status: refunded } };
}
