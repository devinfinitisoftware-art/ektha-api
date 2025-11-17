import { upsertAvailability, getAvailability, generateSlots } from '../services/availability.service.js';
import { Availability } from '../models/Availability.js';
import { Booking } from '../models/Booking.js';
import { isOverlap } from '../utils/overlap.js';

export async function upsertMine(req, res) {
  if (req.user.role !== 'counselor') return res.status(403).json({ error: 'FORBIDDEN' });
  const out = await upsertAvailability(req.user._id, req.body);
  res.json(out);
}

export async function getForCounselor(req, res) {
  const out = await getAvailability(req.params.id);
  res.json(out);
}

// counselor can check his avaibility in his own dashboard - private -----> by talha 
export async function getMine(req, res) {
  if (req.user.role !== 'counselor') return res.status(403).json({ error: 'FORBIDDEN' });
  const out = await getAvailability(req.user._id);
  res.json(out);
}

// Optional helper: preview generated slots for a counselor (no booking writes)
export async function previewSlots(req, res) {
  const counselorId = req.params.id;
  const { from, to, slotSizeMin } = req.query;

  const av = await Availability.findOne({ counselorId }).lean();
  const size = Number(slotSizeMin) || av?.slotSizeMin || 60;
  const weekly = av?.weekly || [];

  let slots = generateSlots(weekly, size, from, to);

  // filter overlaps with existing bookings
  const existing = await Booking.find({
    counselorId,
    status: { $in: ['pending', 'confirmed'] },
    $or: [{ start: { $lt: new Date(to) }, end: { $gt: new Date(from) } }]
  })
    .select('start end')
    .lean();

  if (existing.length) {
    slots = slots.filter(s => !existing.some(b => isOverlap(new Date(s.start), new Date(s.end), b.start, b.end)));
  }

  res.json({ slots });
}
