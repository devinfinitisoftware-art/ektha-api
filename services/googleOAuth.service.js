import { google } from "googleapis";
import { env } from "../config/env.js";

export const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar"];

export function getOAuthClient() {
  if (
    !env.GOOGLE_OAUTH_CLIENT_ID ||
    !env.GOOGLE_OAUTH_CLIENT_SECRET ||
    !env.GOOGLE_OAUTH_REDIRECT_URI
  ) {
    throw new Error("Google OAuth env vars not configured");
  }

  return new google.auth.OAuth2(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI
  );
}

/**
 * Create a calendar client using a stored refreshToken.
 */
export function getCalendarFromRefreshToken(refreshToken) {
  const oauth2Client = getOAuthClient();
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  const calendar = google.calendar({
    version: "v3",
    auth: oauth2Client,
  });

  return { calendar, auth: oauth2Client };
}
