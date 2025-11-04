import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  shareDocSchema,
  listDocsSchema,
  feedbackSchema,
  unshareSchema,
  myDocsSchema,
} from "../../validations/documents.validation.js";
import {
  postShare,
  getBookingDocs,
  postFeedback,
  postUnshare,
  getMyDocs,
} from "../../controllers/documents.controller.js";

const router = Router();

// Student central list
router.get("/docs/me", requireAuth, validate(myDocsSchema), getMyDocs);

// Per-booking share/list
router.post(
  "/bookings/:bookingId/docs/share",
  requireAuth,
  validate(shareDocSchema),
  postShare
);
router.get(
  "/bookings/:bookingId/docs",
  requireAuth,
  validate(listDocsSchema),
  getBookingDocs
);

// Counselor feedback
router.post(
  "/bookings/:bookingId/docs/:docId/feedback",
  requireAuth,
  validate(feedbackSchema),
  postFeedback
);

// Student revoke
router.post(
  "/bookings/:bookingId/docs/:docId/unshare",
  requireAuth,
  validate(unshareSchema),
  postUnshare
);

export default router;
