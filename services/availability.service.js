import { Availability } from "../models/Availability.js";
import { validateWeekly } from "../utils/schedule.js";

export async function upsertAvailability(counselorId, payload) {
  const update = {};
  if (payload.slotSizeMin) update.slotSizeMin = payload.slotSizeMin;
  if (payload.weekly) {
    const check = validateWeekly(payload.weekly);
    if (!check.ok)
      throw { status: 400, code: "INVALID_WEEKLY", message: check.reason };
    update.weekly = payload.weekly;
  }
  const doc = await Availability.findOneAndUpdate(
    { counselorId },
    { $set: update },
    { new: true, upsert: true, lean: true }
  );
  return doc;
}
