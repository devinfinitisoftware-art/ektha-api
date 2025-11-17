import { Availability } from "../models/Availability.js";
import { Booking } from "../models/Booking.js";
import { isOverlap } from "../utils/overlap.js";
import { generateSlots } from "../services/availability.service.js";
import { createBooking, listMyBookings, completeBooking, cancelBooking } from "../services/bookings.service.js";
import { createMeetEvent } from "../services/meet.service.js";
import { logger } from "../utils/logger.js";
export async function searchSlots(req, res) {
  const { counselorId, from, to, slotSizeMin } = req.body;
  const av = await Availability.findOne({ counselorId }).lean();
  const size = slotSizeMin || av?.slotSizeMin || 60;
  const weekly = av?.weekly || [];

  let slots = generateSlots(weekly, size, from, to);

  const existing = await Booking.find({
    counselorId,
    status: { $in: ["pending", "confirmed"] },
    $or: [{ start: { $lt: new Date(to) }, end: { $gt: new Date(from) } }],
  })
    .select("start end")
    .lean();

  if (existing.length) {
    slots = slots.filter(
      (s) =>
        !existing.some((b) =>
          isOverlap(new Date(s.start), new Date(s.end), b.start, b.end)
        )
    );
  }

  res.json({ slots });
}

export async function create(req, res) {
  if (req.user.role !== "student")
    return res.status(403).json({ error: "FORBIDDEN" });
  const out = await createBooking({ studentId: req.user._id, ...req.body });
  res.status(201).json(out);
}

export async function myBookings(req, res) {
  const role = req.query.role || req.user.role;
  const items = await listMyBookings(req.user._id, role);
  res.json({ items });
}

export async function complete(req, res) {
  const out = await completeBooking(req.params.id);
  res.json(out);
}

export async function cancel(req, res) {
  const out = await cancelBooking(req.params.id);
  res.json(out);
}

export async function getById(req, res) {
  const b = await Booking.findById(req.params.id).lean();
  if (!b) return res.status(404).json({ error: 'NOT_FOUND' });
  res.json(b);
}

export async function recreateGoogleMeet(req, res) {
  try {
    const { id } = req.params;
    const booking = await Booking.findById(id);
    if (!booking) return res.status(404).json({ error: "NOT_FOUND" });

    // Authorization: counselor or admin (or student of this booking if you allow)
    const uid = String(req.user?._id || "");
    const isOwner =
      String(booking.counselorId) === uid ||
      String(booking.studentId) === uid ||
      req.user?.role === "admin";
    if (!isOwner) return res.status(403).json({ error: "FORBIDDEN" });

    const start = booking.start instanceof Date ? booking.start : new Date(booking.start);
    const end   = booking.end   instanceof Date ? booking.end   : new Date(booking.end);
    const durationMin = Math.max(15, Math.round((end - start) / 60000));

    const attendees = [];
    if (booking?.studentEmail) attendees.push(booking.studentEmail);
    if (booking?.counselorEmail) attendees.push(booking.counselorEmail);
    // If you don't store emails on booking, fetch minimally from Users collection here.

    const meet = await createMeetEvent({
      topic: `Ektaa Session`,
      startTimeISO: start.toISOString(),
      durationMin,
      timezone: booking.timezone || "UTC",
      // hostEmail: optional; will fallback to GOOGLE_WORKSPACE_IMPERSONATE
      attendees,
    });

    const update = {
      meetingProvider: "google_meet",
      meetingJoinUrl: meet.join_url,
      meetingEventId: meet.id,
      calendarOrganizerEmail: meet.organizer || null,
    };
    await Booking.findByIdAndUpdate(id, { $set: update });

    return res.json({ ok: true, meeting: meet, booking: { ...booking.toObject(), ...update } });
  } catch (err) {
    logger.error({ err }, "recreateGoogleMeet failed");
    if (err?.code === "GOOGLE_MEET_NOT_CONFIGURED") {
      // dev fallback
      const { id } = req.params;
      const noop = {
        id: `noop-${id}`,
        join_url: `https://meet.google.com/lookup/ektaa-noop-${id}`,
        htmlLink: "https://calendar.google.com/calendar/u/0/r",
        noop: true,
        reason: "GOOGLE_MEET_NOT_CONFIGURED",
      };
      await Booking.findByIdAndUpdate(id, {
        $set: {
          meetingProvider: "google_meet",
          meetingJoinUrl: noop.join_url,
          meetingEventId: noop.id,
          calendarOrganizerEmail: null,
        },
      });
      return res.json({ ok: true, meeting: noop, warning: "Google Meet not configured; using placeholder link" });
    }
    return res.status(500).json({ error: "MEET_CREATE_FAILED", message: err?.message || "Failed to create Meet" });
  }
}