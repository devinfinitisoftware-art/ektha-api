import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  getMyVerificationSchema,
  addDocSchema,
  removeDocSchema,
  submitVerificationSchema,
} from "../../validations/counselors.verification.validation.js";
import {
  getMyVerification,
  addVerificationDoc,
  removeVerificationDoc,
  submitVerification,
} from "../../controllers/counselors.verification.controller.js";

const router = Router();

router.get(
  "/me/verification",
  requireAuth,
  validate(getMyVerificationSchema),
  getMyVerification
);
router.post(
  "/me/verification/docs",
  requireAuth,
  validate(addDocSchema),
  addVerificationDoc
);
router.delete(
  "/me/verification/docs",
  requireAuth,
  validate(removeDocSchema),
  removeVerificationDoc
);
router.post(
  "/me/verification/submit",
  requireAuth,
  validate(submitVerificationSchema),
  submitVerification
);

export default router;
