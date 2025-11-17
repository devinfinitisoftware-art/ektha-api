import "../../db/mongoose.js";
import { Booking } from "../../models/Booking.js";

/**
 * Backfill generic meeting fields from legacy Zoom fields.
 * Idempotent: only updates records missing meetingJoinUrl and having zoomJoinUrl.
 */
async function run() {
  let updated = 0;
  const filter = {
    zoomJoinUrl: { $nin: [null, ""] },
    $or: [
      { meetingJoinUrl: { $exists: false } },
      { meetingJoinUrl: null },
      { meetingJoinUrl: "" },
    ],
  };

  const cursor = Booking.find(filter).cursor();
  for await (const b of cursor) {
    const update = {
      meetingProvider: "google_meet",
      meetingJoinUrl: b.zoomJoinUrl,
    };
    if (!b.meetingEventId) update.meetingEventId = null;
    // leave calendarOrganizerEmail as-is (not derivable from zoomStartUrl)

    await Booking.updateOne({ _id: b._id }, { $set: update });
    updated++;
  }
  console.log(`[MeetBackfill] Updated ${updated} bookings.`);
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[MeetBackfill] FAILED:", err?.message || err);
    process.exit(1);
  });