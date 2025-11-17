import { google } from "googleapis";
import { env } from "../../config/env.js";

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

export function isGoogleMeetConfigured() {
  return !!(
    env.GOOGLE_SA_EMAIL &&
    env.GOOGLE_SA_PRIVATE_KEY &&
    env.GOOGLE_WORKSPACE_IMPERSONATE
  );
}

function normalizePrivateKey(v = "") {
  // Handle common .env pitfalls: surrounding quotes, escaped newlines, trailing commas
  return String(v)
    .replace(/^"([\s\S]*)"$/, "$1") // strip surrounding double quotes
    .replace(/\\n/g, "\n") // expand \n to real newlines
    .replace(/\r/g, "") // remove CR
    .replace(/,\s*$/, "") // strip accidental trailing comma
    .trim();
}

function getJwtClient() {
  if (!isGoogleMeetConfigured()) return null;

  const key = normalizePrivateKey(env.GOOGLE_SA_PRIVATE_KEY);
  const jwt = new google.auth.JWT({
    email: env.GOOGLE_SA_EMAIL,
    key,
    scopes: SCOPES,
    subject: env.GOOGLE_WORKSPACE_IMPERSONATE,
  });
  return jwt;
}

export async function getCalendar() {
  const jwt = getJwtClient();
  if (!jwt) return null;
  try {
    await jwt.authorize(); // ensures token ready
  } catch (err) {
    // Most common local error: invalid PEM formatting (ERR_OSSL_UNSUPPORTED)
    // Return null so caller can use a noop fallback without leaking secrets
    return null;
  }
  return google.calendar({ version: "v3", auth: jwt });
}