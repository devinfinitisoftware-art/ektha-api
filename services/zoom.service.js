import { env } from "../config/env.js";
import { zoomFetch } from "../integrations/zoom/client.js";

class ZoomError extends Error {
  constructor(message, { code, status, details } = {}) {
    super(message);
    this.name = "ZoomError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function createMeeting({
  hostEmail,
  topic,
  startTimeISO,  // ISO string in UTC
  durationMin = 60,
  timezone = "UTC",
}) {
  // Fallback if Zoom not configured
  if (!env.ZOOM_ACCOUNT_ID || !env.ZOOM_CLIENT_ID || !env.ZOOM_CLIENT_SECRET) {
    // Return a placeholder "meeting"
    return {
      noop: true,
      join_url: "https://example.com/zoom/noop-join",
      start_url: "https://example.com/zoom/noop-start",
      id: "noop",
    };
  }

  const host = hostEmail || env.ZOOM_DEFAULT_HOST_EMAIL;
  if (!host) throw new Error("ZOOM_DEFAULT_HOST_EMAIL or hostEmail required");

  const payload = {
    topic: topic || "Ektaa Counseling Session",
    type: 2, // scheduled
    start_time: startTimeISO, // Zoom expects ISO; UTC is fine
    duration: durationMin,
    timezone,
    settings: {
      waiting_room: true,
      join_before_host: false,
      participant_video: false,
      host_video: false,
      mute_upon_entry: true,
      approval_type: 2, // no registration auto-approval
    },
  };

  const res = await zoomFetch(`/users/${encodeURIComponent(host)}/meetings`, {
    method: "POST",
    body: payload,
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    // Try to parse Zoom error JSON to detect missing scopes quickly
    let parsed;
    try { parsed = JSON.parse(txt); } catch {}
    const msg = parsed?.message || txt || "Unknown Zoom error";
    if (
      typeof msg === "string" &&
      msg.toLowerCase().includes("does not contain scopes")
    ) {
      throw new ZoomError(
        "Invalid Zoom access token scopes",
        {
          code: "MISSING_SCOPES",
          status: res.status,
          details: {
            required: [
              "meeting:write:meeting",
              "meeting:write:meeting:admin",
            ],
            message: msg,
          },
        }
      );
    }
    throw new ZoomError(`Zoom createMeeting failed ${res.status}`, {
      code: "ZOOM_API_ERROR",
      status: res.status,
      details: { body: txt },
    });
  }
  const json = await res.json();
  return {
    id: json.id,
    join_url: json.join_url,
    start_url: json.start_url,
    start_time: json.start_time,
  };
}
