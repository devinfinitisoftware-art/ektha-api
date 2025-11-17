import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";
import {
  upsertAvailabilitySchema,
  getCounselorAvailabilitySchema,
} from "../../validations/availability.validation.js";
import {
  upsertMine,
  getForCounselor,
  previewSlots,
  getMine,
} from "../../controllers/availability.controller.js";

const router = Router();

// Counselor manages own availability
router.patch(
  "/me",
  requireAuth,
  requireRole("counselor"),
  // validate(upsertAvailabilitySchema),
  upsertMine
);

// api added by talha
router.get(
  "/get-my-availability",
  requireAuth,
  requireRole("counselor"),
  // validate(getCounselorAvailabilitySchema),
  getMine
);

// Public (authed) read: retrieve counselor availability (for building calendar UI)
router.get(
  "/counselor/:id",
  requireAuth,
  // validate(getCounselorAvailabilitySchema),
  getForCounselor
);

// Optional: preview generated slots (query: from,to,slotSizeMin)
router.get(
  "/counselor/:id/preview",
  requireAuth,
  // validate(getCounselorAvailabilitySchema),
  previewSlots
);

export default router;
