import { google } from "googleapis";
import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";

export const SCOPES = ["https://www.googleapis.com/auth/calendar"];

// ---- State helpers ----
export function getGoogleMeetConfigState() {
  const hasSaEmail = Boolean(env.GOOGLE_SA_EMAIL);
  const hasPrivateKey = Boolean(env.GOOGLE_SA_PRIVATE_KEY);
  const hasImpersonate = Boolean(env.GOOGLE_WORKSPACE_IMPERSONATE);

  return {
    hasSaEmail,
    hasPrivateKey,
    hasImpersonate,
    isConfigured: hasSaEmail && hasPrivateKey && hasImpersonate,
  };
}

export function isGoogleMeetConfigured() {
  return getGoogleMeetConfigState().isConfigured;
}

// ---- Key normalization ----
function normalizePrivateKey(raw = "") {
  return String(raw)
    .replace(/^"([\s\S]*)"$/, "$1") // remove wrapping quotes
    .replace(/\\n/g, "\n") // convert \n -> real newlines
    .replace(/\r/g, "")
    .replace(/,\s*$/, "") // remove trailing comma if somehow present
    .trim();
}

// ---- JWT client ----
function getJwtClient() {
  const configState = getGoogleMeetConfigState();
  if (!configState.isConfigured) return null;

  const key = normalizePrivateKey(env.GOOGLE_SA_PRIVATE_KEY);
  if (!key) return null;

  const jwt = new google.auth.JWT({
    email: env.GOOGLE_SA_EMAIL,
    key,
    scopes: SCOPES,
    subject: env.GOOGLE_WORKSPACE_IMPERSONATE,
  });

  return jwt;
}

// ---- Calendar client ----
export async function getCalendar() {
  const configState = getGoogleMeetConfigState();
  logger.debug(
    { configState, scopes: SCOPES },
    "Google Meet configuration state"
  );

  const jwt = getJwtClient();
  if (!jwt) {
    logger.warn(
      { configState, scopes: SCOPES },
      "Google Meet disabled: missing service account configuration"
    );
    return null;
  }

  try {
    await jwt.authorize();
  } catch (err) {
    logger.warn(
      {
        configState,
        scopes: SCOPES,
        error: err?.message,
        code: err?.code,
      },
      "Google Meet JWT authorization failed"
    );
    return null;
  }

  return google.calendar({ version: "v3", auth: jwt });
}
