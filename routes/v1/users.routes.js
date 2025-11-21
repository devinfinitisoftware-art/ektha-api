import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";

import { changePasswordSchema } from "../../validations/users.validation.js";

import {
  getMe,
  updatePersonal,
  updateStudentAcademic,
  updateStudentProfile,
  updatePaymentMethod,
  changePassword,
  updateCounselor,
  adminListUsers,
  adminUserStatistics,
   updateAvatar,
} from "../../controllers/users.controller.js";


import { uploadSingle } from "../../middleware/upload.multer.js";


const router = Router();

// ----- ME -----
router.get("/me", requireAuth, getMe);
router.patch("/me/personal", requireAuth, updatePersonal);

router.post("/me/avatar", requireAuth, uploadSingle, updateAvatar);

// student
router.patch("/me/academic", requireAuth, updateStudentAcademic);
router.patch("/me/profile", requireAuth, updateStudentProfile);

// counselor
router.patch("/me/counselor", requireAuth, updateCounselor);

// payment + password
router.patch("/me/payment-method", requireAuth, updatePaymentMethod);
router.post(
  "/me/change-password",
  requireAuth,
  validate(changePasswordSchema),
  changePassword
);

// ----- ADMIN -----
router.get("/", requireAuth, requireRole("admin"), adminListUsers);

router.get(
  "/statistics/summary",
  requireAuth,
  requireRole("admin"),
  adminUserStatistics
);

export default router;
