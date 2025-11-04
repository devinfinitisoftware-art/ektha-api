import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import {
  listPublicCounselorsSchema,
  getPublicCounselorSchema,
} from "../../validations/public.counselors.validation.js";
import {
  publicListCounselors,
  publicGetCounselor,
} from "../../controllers/public.counselors.controller.js";

const router = Router();

// Public endpoints (no auth)
router.get(
  "/counselors",
  validate(listPublicCounselorsSchema),
  publicListCounselors
);
router.get(
  "/counselors/:id",
  validate(getPublicCounselorSchema),
  publicGetCounselor
);

export default router;
