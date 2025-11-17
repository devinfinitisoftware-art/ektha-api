import { Availability } from "../models/Availability.js";
import { validateWeekly } from "../utils/schedule.js";

/**
 * Generate candidate slots from weekly rules within [fromISO, toISO),
 * stepping by slotSizeMin. All dates are UTC ISO strings.
 */

// update dow max to 7 ---> by talha
export function generateSlots(weekly = [], slotSizeMin = 60, fromISO, toISO) {
  const from = new Date(fromISO);
  const to = new Date(toISO);
  const stepMs = slotSizeMin * 60 * 1000;
  const out = [];

  for (let d = new Date(from); d < to; d = new Date(d.getTime() + 24 * 60 * 60 * 1000)) {
    // Convert JavaScript getDay() (0=Sun,6=Sat) to our DOW (1=Mon,7=Sun)
    const jsDow = d.getUTCDay(); // 0=Sunday, 6=Saturday
    const ourDow = jsDow === 0 ? 7 : jsDow; // Convert to 1=Mon, 7=Sun
    
    const rules = weekly.filter((w) => w.dow === ourDow);
    if (!rules.length) continue;

    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0);

    for (const r of rules) {
      const segStart = dayStart + r.startMin * 60 * 1000;
      const segEnd = dayStart + r.endMin * 60 * 1000;

      for (let t = segStart; t + stepMs <= segEnd; t += stepMs) {
        const s = new Date(t);
        const e = new Date(t + stepMs);
        if (s >= from && e <= to) {
          out.push({ start: s.toISOString(), end: e.toISOString() });
        }
      }
    }
  }
  return out;
}

/**
 * Upsert counselor weekly availability and slot size with validation.
 */
export async function upsertAvailability(counselorId, payload) {
  const update = {};
  if (payload.slotSizeMin) update.slotSizeMin = payload.slotSizeMin;

  if (payload.weekly) {
    const check = validateWeekly(payload.weekly);
    if (!check.ok) {
      throw { status: 400, code: "INVALID_WEEKLY", message: check.reason };
    }
    update.weekly = payload.weekly;
  }

  const doc = await Availability.findOneAndUpdate(
    { counselorId },
    { $set: update },
    { new: true, upsert: true, lean: true }
  );
  return doc;
}

/**
 * Read counselor availability; returns a sensible default if none exists yet.
 */
export async function getAvailability(counselorId) {
  const doc = await Availability.findOne({ counselorId }).lean();
  return doc || { counselorId, weekly: [], slotSizeMin: 60 };
}
