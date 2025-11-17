import {
  getCalendar,
  isGoogleMeetConfigured,
} from "../integrations/google/calendar.client.js";

class MeetError extends Error {
  constructor(message, { code, status, details } = {}) {
    super(message);
    this.name = "MeetError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Create a Google Calendar event with a Google Meet link.
 * Returns: { id, join_url, htmlLink, start_time, end_time, organizer }
 */
export async function createMeetEvent({
  hostEmail, // optional; falls back to env.GOOGLE_WORKSPACE_IMPERSONATE
  topic,
  startTimeISO, // ISO UTC
  durationMin = 60,
  timezone = "UTC",
  attendees = [], // array of emails
}) {
  if (!isGoogleMeetConfigured()) {
    // Keep the platform usable in dev: return a placeholder like previous Zoom noop
    return {
      id: "noop",
      join_url: "https://meet.google.com/lookup/ektaa-noop",
      htmlLink: "https://calendar.google.com/calendar/u/0/r",
      start_time: startTimeISO,
      end_time: new Date(
        new Date(startTimeISO).getTime() + durationMin * 60000
      ).toISOString(),
      organizer: hostEmail || "noop@example.com",
      noop: true,
      reason: "GOOGLE_MEET_NOT_CONFIGURED",
    };
  }

  const calendar = await getCalendar();
  if (!calendar) {
    // Authorization failed (likely key formatting) — return noop placeholder
    return {
      id: "noop",
      join_url: "https://meet.google.com/lookup/ektaa-noop",
      htmlLink: "https://calendar.google.com/calendar/u/0/r",
      start_time: startTimeISO,
      end_time: new Date(
        new Date(startTimeISO).getTime() + durationMin * 60000
      ).toISOString(),
      organizer: hostEmail || "noop@example.com",
      noop: true,
      reason: "GOOGLE_MEET_NOT_CONFIGURED",
    };
  }

  const start = { dateTime: startTimeISO, timeZone: timezone || "UTC" };
  const end = {
    dateTime: new Date(
      new Date(startTimeISO).getTime() + durationMin * 60000
    ).toISOString(),
    timeZone: timezone || "UTC",
  };

  const requestId = `meet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const body = {
    summary: topic || "Ektaa Counseling Session",
    start,
    end,
    attendees: attendees.filter(Boolean).map((email) => ({ email })),
    conferenceData: {
      createRequest: {
        requestId,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    },
    reminders: { useDefault: true },
  };

  const calendarId = hostEmail || undefined; // if not provided, JWT.subject mailbox is used
  try {
    const res = await calendar.events.insert({
      calendarId: calendarId || "primary",
      requestBody: body,
      conferenceDataVersion: 1,
      sendUpdates: "all", // emails attendees
    });

    const event = res.data;
    const joinFromEntryPoints = event?.conferenceData?.entryPoints?.find(
      (e) => e.entryPointType === "video"
    )?.uri;
    const joinUrl = event?.hangoutLink || joinFromEntryPoints;

    return {
      id: event.id,
      htmlLink: event.htmlLink,
      join_url: joinUrl,
      start_time: event.start?.dateTime,
      end_time: event.end?.dateTime,
      organizer: event.organizer?.email,
    };
  } catch (err) {
    throw new MeetError("Google Meet create failed", {
      code: "MEET_CREATE_FAILED",
      status: err?.code || 500,
      details: err?.errors || err?.message,
    });
  }
}