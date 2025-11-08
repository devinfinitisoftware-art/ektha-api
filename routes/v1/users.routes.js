import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";

import {
  updatePersonalSchema,
  updateStudentAcademicSchema,
  updateStudentProfileSchema,
  updatePaymentMethodSchema,
  changePasswordSchema,
  updateCounselorSchema,
  adminListSchema,
} from "../../validations/users.validation.js";

import {
  getMe,
  updatePersonal,
  updateStudentAcademic,
  updateStudentProfile,
  updatePaymentMethod,
  changePassword,
  updateCounselor,
  adminListUsers,
  adminUserStatistics
} from "../../controllers/users.controller.js";

const router = Router();

// ----- ME -----
router.get("/me", requireAuth, getMe);
router.patch(
  "/me/personal",
  requireAuth,
  // validate(updatePersonalSchema),
  updatePersonal
);

// student
router.patch(
  "/me/academic",
  requireAuth,
  // validate(updateStudentAcademicSchema),
  updateStudentAcademic
);
router.patch(
  "/me/profile",
  requireAuth,
  // validate(updateStudentProfileSchema),
  updateStudentProfile
);

// counselor
router.patch(
  "/me/counselor",
  requireAuth,
  // validate(updateCounselorSchema),
  updateCounselor
);

// payment + password
router.patch(
  "/me/payment-method",
  requireAuth,
  // validate(updatePaymentMethodSchema),
  updatePaymentMethod
);
router.post(
  "/me/change-password",
  requireAuth,
  validate(changePasswordSchema),
  changePassword
);

// ----- ADMIN -----
router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  // validate(adminListSchema),
  adminListUsers
);

router.get(
  "/statistics/summary",
  requireAuth,
  requireRole("admin"),
  adminUserStatistics
);

export default router;
