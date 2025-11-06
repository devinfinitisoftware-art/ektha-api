import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";
import {
  adminListCounselorsSchema,
  adminVerifyCounselorSchema,
  adminGetCounselorSchema,
} from "../../validations/admin.counselors.validation.js";
import {
  adminListCounselors,
  adminVerifyCounselor,
  adminGetCounselor,
} from "../../controllers/admin.counselors.controller.js";

const router = Router();

router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validate(adminListCounselorsSchema),
  adminListCounselors
);
router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate(adminGetCounselorSchema),
  adminGetCounselor
);
router.patch(
  "/:id/verify",
  requireAuth,
  requireRole("admin"),
  validate(adminVerifyCounselorSchema),
  adminVerifyCounselor
);

export default router;
