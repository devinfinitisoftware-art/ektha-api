import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";

// ---- Load .env from project root ----
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

// Use the SAME normalization logic as your app
function normalizePrivateKey(raw = "") {
  return String(raw)
    .replace(/^"([\s\S]*)"$/, "$1") // remove wrapping quotes if present
    .replace(/\\n/g, "\n")          // turn \n into real newlines
    .replace(/\r/g, "")
    .replace(/,\s*$/, "")           // strip trailing comma if any
    .trim();
}

async function main() {
  const {
    GOOGLE_SA_EMAIL,
    GOOGLE_SA_PRIVATE_KEY,
    GOOGLE_WORKSPACE_IMPERSONATE,
  } = process.env;

  console.log("=== ENV CHECK ===");
  console.log("GOOGLE_SA_EMAIL:", GOOGLE_SA_EMAIL || "<missing>");
  console.log(
    "GOOGLE_WORKSPACE_IMPERSONATE:",
    GOOGLE_WORKSPACE_IMPERSONATE || "<missing>"
  );

  if (!GOOGLE_SA_EMAIL || !GOOGLE_SA_PRIVATE_KEY) {
    console.error("❌ Missing GOOGLE_SA_EMAIL or GOOGLE_SA_PRIVATE_KEY");
    process.exit(1);
  }

  const key = normalizePrivateKey(GOOGLE_SA_PRIVATE_KEY);

  console.log("\n=== KEY CHECK ===");
  console.log("Key length:", key.length);
  console.log("Key first line:", key.split("\n")[0]);
  console.log("Key last line:", key.split("\n").slice(-1)[0]);

  // Build JWT client
  const jwt = new google.auth.JWT({
    email: GOOGLE_SA_EMAIL,
    key,
    scopes: SCOPES,
    subject: GOOGLE_WORKSPACE_IMPERSONATE || undefined,
  });

  console.log("\n=== JWT AUTHORIZE ===");
  try {
    await jwt.authorize();
    console.log("✅ JWT authorized successfully");
  } catch (err) {
    console.error("❌ JWT authorize failed");
    console.error("Message:", err.message);
    console.error("Code:", err.code);
    console.error("Response data:", err.response?.data);
    process.exit(1);
  }

  console.log("\n=== CALENDAR API TEST ===");
  const calendar = google.calendar({ version: "v3", auth: jwt });

  try {
    const res = await calendar.calendarList.list({ maxResults: 5 });
    console.log("✅ Calendar API worked");
    console.log(
      "Calendars:",
      (res.data.items || []).map((c) => ({
        id: c.id,
        summary: c.summary,
      }))
    );
  } catch (err) {
    console.error("❌ Calendar API call failed");
    console.error("Message:", err.message);
    console.error("Code:", err.code);
    console.error("Response data:", err.response?.data);
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
