import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import {
  listMyPayments,
  adminListPayments,
  adminGetPayment,
} from "../../controllers/payments.controller.js";

const router = Router();

router.get("/me", requireAuth, listMyPayments);

router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  adminListPayments
);

router.get(
  "/:id",
  requireAuth,
  requireRole("admin"),
  adminGetPayment
);

export default router;
