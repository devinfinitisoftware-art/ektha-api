import { google } from "googleapis";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { logger } from "../utils/logger.js";

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

class MeetError extends Error {
  constructor(message, { code, status, details } = {}) {
    super(message);
    this.name = "MeetError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// Helper: OAuth client for counselor (using stored refresh token)
async function getOAuthClientForCounselor(counselorId) {
  const user = await User.findById(counselorId)
    .select("email googleCalendar")
    .lean();

  if (!user) {
    throw new MeetError("Counselor not found", {
      code: "COUNSELOR_NOT_FOUND",
      status: 404,
    });
  }

  const gc = user.googleCalendar || {};
  if (!gc.connected || !gc.refreshToken) {
    throw new MeetError("Counselor calendar not connected", {
      code: "COUNSELOR_CALENDAR_NOT_CONNECTED",
      status: 400,
    });
  }

  if (
    !env.GOOGLE_OAUTH_CLIENT_ID ||
    !env.GOOGLE_OAUTH_CLIENT_SECRET ||
    !env.GOOGLE_OAUTH_REDIRECT_URI
  ) {
    throw new MeetError("Google OAuth env vars missing", {
      code: "GOOGLE_OAUTH_MISCONFIGURED",
      status: 500,
    });
  }

  const oauth2Client = new google.auth.OAuth2(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI
  );

  // use stored refresh token
  oauth2Client.setCredentials({
    refresh_token: gc.refreshToken,
  });

  // This will refresh access token if needed
  await oauth2Client.getAccessToken();

  return {
    client: oauth2Client,
    googleEmail: gc.email || user.email,
  };
}

/**
 * Create a Google Calendar event with Google Meet
 * under the counselor’s own Google account.
 *
 * Returns: { id, join_url, htmlLink, start_time, end_time, organizer }
 */
export async function createMeetEventForCounselor({
  counselorId,
  topic,
  startTimeISO,
  durationMin = 60,
  timezone = "UTC",
  attendees = [],
}) {
  try {
    const { client, googleEmail } = await getOAuthClientForCounselor(
      counselorId
    );

    const calendar = google.calendar({
      version: "v3",
      auth: client,
    });

    const start = {
      dateTime: startTimeISO,
      timeZone: timezone || "UTC",
    };

    const endDateTime = new Date(
      new Date(startTimeISO).getTime() + durationMin * 60000
    ).toISOString();

    const end = {
      dateTime: endDateTime,
      timeZone: timezone || "UTC",
    };

    const requestId = `meet-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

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

    const res = await calendar.events.insert({
      calendarId: "primary", // counselor’s primary calendar
      requestBody: body,
      conferenceDataVersion: 1,
      sendUpdates: "all",
    });

    const event = res.data;

    const videoEntry =
      event?.conferenceData?.entryPoints?.find(
        (e) => e.entryPointType === "video"
      ) || event?.conferenceData?.entryPoints?.[0];

    const joinUrl =
      videoEntry?.uri || event?.hangoutLink || event?.htmlLink || null;

    if (!joinUrl) {
      throw new MeetError("Google Meet join URL not returned", {
        code: "GOOGLE_MEET_NO_JOIN_URL",
        status: 500,
      });
    }

    return {
      id: event.id,
      htmlLink: event.htmlLink,
      join_url: joinUrl,
      start_time: event.start?.dateTime || event.start?.date,
      end_time: event.end?.dateTime || event.end?.date,
      organizer: event.organizer?.email || googleEmail || null,
    };
  } catch (err) {
    if (err instanceof MeetError) throw err;

    logger.error(
      {
        error: err?.message,
        code: err?.code,
        status: err?.response?.status,
      },
      "createMeetEventForCounselor failed"
    );

    throw new MeetError("Google Meet create failed", {
      code: "MEET_CREATE_FAILED",
      status: err?.response?.status || 500,
      details: err?.response?.data || err?.message,
    });
  }
}
