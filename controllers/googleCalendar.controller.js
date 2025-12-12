import { google } from "googleapis";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { logger } from "../utils/logger.js";

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

function getOAuth2Client() {
  if (
    !env.GOOGLE_OAUTH_CLIENT_ID ||
    !env.GOOGLE_OAUTH_CLIENT_SECRET ||
    !env.GOOGLE_OAUTH_REDIRECT_URI
  ) {
    throw new Error("Google OAuth env vars are missing");
  }

  return new google.auth.OAuth2(
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI
  );
}

/**
 * GET /api/v1/google/calendar/connect-url
 * Returns the Google OAuth URL for the logged-in counselor.
 */
export async function getCalendarConnectUrl(req, res) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "UNAUTHENTICATED" });
    }

    if (!["counselor", "admin"].includes(req.user.role)) {
      return res.status(403).json({
        error: "ONLY_COUNSELOR",
        message: "Only counselors can connect Calendar",
      });
    }

    const oauth2Client = getOAuth2Client();

    const state = Buffer.from(
      JSON.stringify({
        userId: req.user._id.toString(),
        ts: Date.now(),
      })
    ).toString("base64url");

    const url = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: SCOPES,
      state,
      redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI, 
    });

    return res.json({ url });
  } catch (err) {
    logger.error({ err }, "getCalendarConnectUrl failed");
    return res.status(500).json({ error: "OAUTH_URL_FAILED" });
  }
}

/**
 * GET /api/v1/google/calendar/callback
 * Handles the OAuth redirect from Google.
 */
export async function calendarCallback(req, res) {
  const { code, state } = req.query;

  if (!code) {
    logger.warn({ query: req.query }, "Google callback without code");
    return res.status(400).send("Missing authorization code.");
  }

  let decoded;
  try {
    decoded = JSON.parse(
      Buffer.from(String(state || ""), "base64url").toString("utf8")
    );
  } catch (err) {
    logger.error({ err, state }, "Failed to decode state parameter");
    return res.status(400).send("Invalid state parameter.");
  }

  const userId = decoded?.userId;
  if (!userId) {
    logger.error({ decoded }, "State missing userId");
    return res.status(400).send("Invalid state (no user).");
  }

  try {
    const oauth2Client = getOAuth2Client();

    // 1) Exchange code for tokens
    const { tokens } = await oauth2Client.getToken(String(code));
    // tokens may contain: access_token, refresh_token, scope, token_type, expiry_date, id_token

    // 2) Persist on user (no userinfo call, just trust Google tokens)
    await User.findByIdAndUpdate(userId, {
      $set: {
        googleCalendar: {
          connected: true,
          // we DON'T call userinfo here to avoid extra scope issues
          email: null,
          refreshToken: tokens.refresh_token || null,
          accessToken: tokens.access_token || null,
          scope: tokens.scope || null,
          tokenType: tokens.token_type || null,
          expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
        },
      },
    });

    logger.info(
      { userId },
      "Google Calendar connected successfully (tokens stored)"
    );

    return res.send(`
      <html>
        <body style="font-family: sans-serif; text-align: center; padding-top: 40px;">
          <h2>Google Calendar connected ✅</h2>
          <p>You can close this window and go back to your Dashboard.</p>
        </body>
      </html>
    `);
  } catch (err) {
    logger.error(
      {
        err,
        message: err?.message,
        responseData: err?.response?.data,
      },
      "Google Calendar callback failed"
    );

    return res.status(500).send(`
      <html>
        <body style="font-family: sans-serif; text-align: center; padding-top: 40px;">
          <h2>Failed to connect Google Calendar ❌</h2>
          <p>${err?.message || "Something went wrong while connecting your Google account."}</p>
        </body>
      </html>
    `);
  }
}
