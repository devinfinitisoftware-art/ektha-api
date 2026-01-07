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
  adminCounselorStatistics,
  adminPendingCounselorApprovals,
  getAdminDashboardStats
} from "../../controllers/admin.counselors.controller.js";

const router = Router();


// comment validation by talha 
router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  // validate(adminListCounselorsSchema),
  adminListCounselors
);
router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  // validate(adminGetCounselorSchema),
  adminGetCounselor
);
router.patch(
  "/:id/verify",
  requireAuth,
  requireRole("admin"),
  // validate(adminVerifyCounselorSchema),
  adminVerifyCounselor
);

// apis added by talha
router.get(
  "/statistics/summary",
  requireAuth,
  requireRole("admin"),
  adminCounselorStatistics
);

router.get(
  "/statistics/pending-approvals",
  requireAuth,
  requireRole("admin"),
  adminPendingCounselorApprovals
);

router.get(
  "/dashboard/stats",
  requireAuth,
  requireRole("admin"),
  getAdminDashboardStats
);

export default router;
