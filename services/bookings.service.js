/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { Availability } from "../models/Availability.js";
import { Service } from "../models/Service.js";
import {
  createBookingPayment,
  attachPaymentToBooking,
  refundPayment,
} from "./payments.service.js";
import { refundPercent } from "../utils/policy.js";
import { createMeetEventForCounselor } from "../services/meet.service.js";
import { User } from "../models/User.js";
import { bus, EVENTS } from "../utils/events.js";
import { initializeChatOnBookingApproval } from "./chat.service.js";
import { getIO } from "../socket.js";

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
    .populate(
      "counselorId",
      "firstName lastName fullName avatarUrl hourlyRate ratingAvg ratingCount subjects degree bio"
    )
    .populate("studentId", "firstName lastName fullName email")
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
  serviceId, // Optional
  start,
  end,
  timezone,
  paymentMethodId,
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
      message: "Counselor has not set their hourly rate",
    };
  }

  const basePrice = counselor.hourlyRate;

  // --- If serviceId provided, validate it belongs to counselor
  let actualServiceId = serviceId;
  if (serviceId) {
    const svc = await Service.findById(serviceId).select("counselorId").lean();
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
  const basePriceUSD = counselor.hourlyRate * hours;
  const baseAmountCents = Math.max(
    100,
    Math.round(basePriceUSD * 100) // at least $1
  );

  if (!paymentMethodId) {
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "paymentMethodId is required",
    };
  }

  // --- Charge student & create Payment doc ---
  let payment;
  try {
    const result = await createBookingPayment({
      studentId,
      counselorId,
      serviceId: actualServiceId,
      baseAmountCents,
      paymentMethodId,
      metadata: {
        start: startDt.toISOString(),
        end: endDt.toISOString(),
      },
    });
    payment = result.payment;
  } catch (err) {
    console.error("createBookingPayment error:", err);

    // Wrap Stripe error into a clean HTTP-friendly error
    throw {
      status: err.statusCode || 402,
      code: err.code || "PAYMENT_FAILED",
      message:
        err.message ||
        "Payment failed. Please try again with a different payment method.",
    };
  }

  const av = await Availability.findOne({ counselorId }).lean();

  // --- Create booking with link to Payment ---
  const booking = await Booking.create({
    studentId,
    counselorId,
    serviceId: actualServiceId,
    start: startDt,
    end: endDt,
    timezone,
    status: "pending", // counselor approves later
    paymentId: payment._id,
  });

  // Link back bookingId on Payment
  await attachPaymentToBooking(payment._id, booking._id);

  return {
    booking: booking.toObject(),
    paymentId: payment._id,
    availability: av || null,
  };
}

export async function approveBooking({ bookingId, user }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };
  }

  const isOwner =
    String(booking.counselorId) === String(user._id) || user.role === "admin";

  if (!isOwner) {
    throw { status: 403, code: "FORBIDDEN", message: "FORBIDDEN" };
  }

  if (booking.status !== "pending") {
    throw {
      status: 400,
      code: "BAD_STATE",
      message: "Only pending bookings can be approved",
    };
  }

  // Re-check overlap in case something changed since request
  const overlaps = await findOverlaps(
    booking.counselorId,
    booking.start.toISOString(),
    booking.end.toISOString()
  );

  const other = overlaps.filter((b) => String(b._id) !== String(booking._id));

  if (other.length) {
    throw {
      status: 409,
      code: "TIME_UNAVAILABLE",
      message: "Selected slot is no longer available",
    };
  }

  // ---- Confirm booking ----
  booking.status = "confirmed";
  await booking.save();

  setImmediate(async () => {
    try {
      await initializeChatOnBookingApproval(booking._id);
    } catch (err) {
      console.error("Failed to initialize chat:", err);
      // Don't fail the booking approval if chat init fails
    }
  });

  let meeting = null;

  // ---- Create Google Meet DIRECTLY (sync, before response) ----
  try {
    const result = await recreateBookingMeet({
      bookingId: booking._id.toString(),
      currentUser: user, // counselor or admin
    });

    meeting = result.meeting;
  } catch (err) {
    if (err?.code === "COUNSELOR_CALENDAR_NOT_CONNECTED") {
      console.warn(
        "Counselor calendar not connected; skipping Meet creation on approval",
        {
          bookingId: booking._id.toString(),
          counselorId: booking.counselorId.toString(),
        }
      );
    } else {
      console.error("Meet creation error in approveBooking:", {
        bookingId: booking._id.toString(),
        message: err?.message,
        code: err?.code,
        status: err?.status,
        details: err?.details,
      });
    }
    // We do NOT throw here – booking stays confirmed even if Meet fails
  }

  const bookingIdStr = booking._id.toString();
  const counselorIdStr = booking.counselorId.toString();
  const startISO = booking.start.toISOString();
  const meetingCopy = meeting; // capture for closure

  // ---- Notifications in background ONLY ----
  setImmediate(() => {
    try {
      // booking confirmed event
      bus.emit(EVENTS.BOOKING_CONFIRMED, { bookingId: bookingIdStr });

      // meeting created event (if meet was created)
      if (meetingCopy?.join_url) {
        bus.emit(EVENTS.MEETING_CREATED, {
          bookingId: bookingIdStr,
          counselorId: counselorIdStr,
          joinUrl: meetingCopy.join_url,
          startTime: startISO,
        });
      }
    } catch (err) {
      console.error("Error emitting booking events in approveBooking:", err);
    }
  });

  // Optionally reload to get meeting fields if recreateBookingMeet updated booking
  const fresh = await Booking.findById(booking._id).lean();

  return {
    booking: fresh,
    meeting: meetingCopy || null,
  };
}

export async function rejectBooking({ bookingId, user }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };
  }

  const isOwner =
    String(booking.counselorId) === String(user._id) || user.role === "admin";
  if (!isOwner) {
    throw { status: 403, code: "FORBIDDEN", message: "FORBIDDEN" };
  }

  if (booking.status !== "pending") {
    throw {
      status: 400,
      code: "BAD_STATE",
      message: "Only pending bookings can be rejected",
    };
  }

  let paymentInfo = null;
  if (booking.paymentId) {
    paymentInfo = await refundPayment({
      paymentId: booking.paymentId,
      percent: 100,
      reason: "Counselor rejected booking",
    });
  }

  booking.status = "canceled";
  await booking.save();

  const conversation = await initializeChatOnBookingApproval(booking._id);

  // Notify users via Socket.IO if they're online
  if (conversation) {
    try {
      const io = getIO();
      
      io.emitToUser(booking.studentId.toString(), "conversation_created", {
        conversation,
        bookingId: booking._id.toString(),
      });
      
      io.emitToUser(booking.counselorId.toString(), "conversation_created", {
        conversation,
        bookingId: booking._id.toString(),
      });
      
      logger.info(`Chat initialized for booking ${booking._id}`);
    } catch (error) {
      logger.error({ error }, "Failed to emit conversation created event");
    }
  }

  return {
    ...booking.toObject(),
    payment: paymentInfo,
  };
}

/**
 * Complete a booking (captures payment)
 */
export async function completeBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw { status: 404, code: "NOT_FOUND" };
  if (booking.status !== "confirmed") throw { status: 400, code: "BAD_STATE" };

  if (!booking.paymentId) {
    throw {
      status: 400,
      code: "BAD_STATE",
      message: "Booking has no payment attached",
    };
  }

  const payment = await Payment.findById(booking.paymentId);
  if (!payment) {
    throw { status: 404, code: "PAYMENT_NOT_FOUND" };
  }

  if (payment.status !== "paid") {
    payment.status = "paid";
    payment.providerStatus = payment.providerStatus || "succeeded";
    await payment.save();
  }

  booking.status = "completed";

  await booking.save();

  queueMicrotask(() =>
    bus.emit(EVENTS.PAYMENT_CAPTURED, {
      bookingId: booking._id.toString(),
      paymentId: payment._id.toString(),
    })
  );

  return {
    ...booking.toObject(),
    payment: payment.toObject(),
  };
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

  let paymentInfo = null;

  if (pct > 0 && booking.paymentId) {
    paymentInfo = await refundPayment({
      paymentId: booking.paymentId,
      percent: pct,
      reason: "User canceled booking",
    });
  }

  booking.status = "canceled";
  await booking.save();

  queueMicrotask(() =>
    bus.emit(EVENTS.BOOKING_CANCELED, {
      bookingId: booking._id.toString(),
      refundPercent: pct,
    })
  );

  return {
    ...booking.toObject(),
    payment: paymentInfo,
  };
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



/**
 * Create INSTANT booking:
 * - Validates time + overlap
 * - Computes price and creates escrow intent (requires_capture)
 * - Commits booking as CONFIRMED (no counselor approval)
 * - Tries to create Google Meet (best effort)
 * - Triggers notifications/chat (best effort)
 */
export async function createInstantBooking({
  studentId,
  counselorId,
  serviceId, // Optional
  start,
  end,
  timezone,
  paymentMethodId,
  currentUser, //  pass req.user from controller (student)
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

  // --- Get counselor hourly rate
  const counselor = await User.findById(counselorId)
    .select("hourlyRate") // (optional: add instantBookingEnabled here)
    .lean();

  if (!counselor) {
    throw { status: 404, code: "NOT_FOUND", message: "Counselor not found" };
  }

  if (!counselor.hourlyRate || counselor.hourlyRate <= 0) {
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "Counselor has not set their hourly rate",
    };
  }

  // --- Validate service belongs to counselor (if provided)
  let actualServiceId = serviceId;
  if (serviceId) {
    const svc = await Service.findById(serviceId).select("counselorId").lean();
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
  }

  const durationMin = Math.max(15, Math.round((endDt - startDt) / 60000));
  const hours = durationMin / 60;
  const basePriceUSD = counselor.hourlyRate * hours;
  const baseAmountCents = Math.max(100, Math.round(basePriceUSD * 100));

  if (!paymentMethodId) {
    throw {
      status: 400,
      code: "BAD_REQUEST",
      message: "paymentMethodId is required",
    };
  }

  // --- Charge student & create Payment doc (auth / requires_capture)
  let payment;
  try {
    const result = await createBookingPayment({
      studentId,
      counselorId,
      serviceId: actualServiceId,
      baseAmountCents,
      paymentMethodId,
      metadata: {
        start: startDt.toISOString(),
        end: endDt.toISOString(),
        mode: "instant",
      },
    });
    payment = result.payment;
  } catch (err) {
    throw {
      status: err.statusCode || 402,
      code: err.code || "PAYMENT_FAILED",
      message:
        err.message ||
        "Payment failed. Please try again with a different payment method.",
    };
  }

  const av = await Availability.findOne({ counselorId }).lean();

  // --- Create booking as CONFIRMED immediately
  const booking = await Booking.create({
    studentId,
    counselorId,
    serviceId: actualServiceId,
    start: startDt,
    end: endDt,
    timezone,
    status: "confirmed", // ✅ instant confirm
    paymentId: payment._id,
  });

  await attachPaymentToBooking(payment._id, booking._id);

  // --- Best-effort: initialize chat
  setImmediate(async () => {
    try {
      await initializeChatOnBookingApproval(booking._id);
    } catch (err) {
      console.error("Failed to initialize chat (instant):", err);
    }
  });

  // --- Best-effort: create meet (DON'T fail booking if calendar not connected)
  let meeting = null;
  try {
    const result = await recreateBookingMeet({
      bookingId: booking._id.toString(),
      currentUser: currentUser || { _id: studentId, role: "student" }, // student is allowed
    });
    meeting = result.meeting;
  } catch (err) {
    if (err?.code === "COUNSELOR_CALENDAR_NOT_CONNECTED") {
      console.warn(
        "Counselor calendar not connected; skipping Meet creation (instant)",
        { bookingId: booking._id.toString(), counselorId: String(counselorId) }
      );
    } else {
      console.error("Meet creation error in createInstantBooking:", {
        bookingId: booking._id.toString(),
        message: err?.message,
        code: err?.code,
        status: err?.status,
      });
    }
  }

  // --- Best-effort: emit events
  const bookingIdStr = booking._id.toString();
  const counselorIdStr = booking.counselorId.toString();
  const startISO = booking.start.toISOString();
  const meetingCopy = meeting;

  setImmediate(() => {
    try {
      bus.emit(EVENTS.BOOKING_CONFIRMED, { bookingId: bookingIdStr });

      if (meetingCopy?.join_url) {
        bus.emit(EVENTS.MEETING_CREATED, {
          bookingId: bookingIdStr,
          counselorId: counselorIdStr,
          joinUrl: meetingCopy.join_url,
          startTime: startISO,
        });
      }
    } catch (err) {
      console.error("Error emitting booking events (instant):", err);
    }
  });

  // reload (so meeting fields show if updated)
  const fresh = await Booking.findById(booking._id).lean();

  return {
    booking: fresh,
    paymentId: payment._id,
    availability: av || null,
    meeting: meetingCopy || null,
  };
}
