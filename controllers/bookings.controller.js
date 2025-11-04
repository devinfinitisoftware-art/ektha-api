import { Availability } from "../models/Availability.js";
import { Booking } from "../models/Booking.js";
import { isOverlap } from "../utils/overlap.js";
import { generateSlots } from "../services/availability.service.js";
import {
  createBooking,
  listMyBookings,
  completeBooking,
  cancelBooking,
} from "../services/bookings.service.js";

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