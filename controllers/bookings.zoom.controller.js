import { Booking } from "../models/Booking.js";
import { createMeeting } from "../services/zoom.service.js";
import { logger } from "../utils/logger.js";

export async function recreateMeeting(req, res) {
  try {
    const { id } = req.params;
    const booking = await Booking.findById(id);
    if (!booking) return res.status(404).json({ error: "NOT_FOUND" });

    const start = booking.start instanceof Date
      ? booking.start
      : new Date(booking.start);
    const end = booking.end instanceof Date ? booking.end : new Date(booking.end);
    const durationMin = Math.max(15, Math.round((end - start) / 60000));

    const meeting = await createMeeting({
      topic: `Ektaa Session`,
      startTimeISO: start.toISOString(),
      durationMin,
      timezone: booking.timezone || "UTC",
      // hostEmail: optional; service will fallback to env.ZOOM_DEFAULT_HOST_EMAIL
    });

    // If Zoom is not configured, we still update placeholders to keep flow consistent
    const update = {
      zoomJoinUrl: meeting.join_url,
      zoomStartUrl: meeting.start_url,
    };
    await Booking.findByIdAndUpdate(id, { $set: update });

    return res.json({ ok: true, meeting, booking: { ...booking.toObject(), ...update } });
  } catch (err) {
    const message = String(err?.message || "Zoom error");

    // Graceful fallback: create placeholder meeting when scopes are missing
    if (err?.code === "MISSING_SCOPES" || message.includes("does not contain scopes")) {
      const { id } = req.params;
      const noopMeeting = {
        id: `noop-${id}`,
        join_url: `https://example.com/zoom/noop-join/${id}`,
        start_url: `https://example.com/zoom/noop-start/${id}`,
        noop: true,
        reason: "MISSING_SCOPES",
      };
      await Booking.findByIdAndUpdate(id, {
        $set: { zoomJoinUrl: noopMeeting.join_url, zoomStartUrl: noopMeeting.start_url },
      });
      logger.warn({ err }, "Zoom scopes missing; using placeholder meeting");
      return res.json({ ok: true, meeting: noopMeeting, warning: "Zoom app missing scopes; using placeholder URLs" });
    }

    // Misconfiguration: no default host available
    if (message.includes("ZOOM_DEFAULT_HOST_EMAIL")) {
      return res.status(500).json({
        error: "CONFIG",
        message:
          "Set ZOOM_DEFAULT_HOST_EMAIL in your environment or provide a hostEmail when recreating a meeting.",
      });
    }

    logger.error({ err }, "recreateMeeting failed");
    return res.status(500).json({
      error: "ZOOM_CREATE_FAILED",
      message: "Unable to create Zoom meeting",
      details: err?.message,
    });
  }
}
