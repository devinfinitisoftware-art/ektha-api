import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  getCalendarConnectUrl,
  calendarCallback,
} from "../../controllers/googleCalendar.controller.js";

const router = Router();

// Counselor clicks "Connect Google Calendar" in dashboard → frontend calls this
router.get("/calendar/connect-url", requireAuth, getCalendarConnectUrl);

// Google redirects here with ?code=...&state=...
router.get("/calendar/callback", calendarCallback);

export default router;
