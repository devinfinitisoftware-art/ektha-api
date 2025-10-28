import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";

import {
  createServiceSchema,
  updateServiceSchema,
  idParamSchema,
  listPublicSchema,
  listMineSchema,
  adminApproveSchema,
} from "../../validations/service.validation.js";

import {
  listPublic,
  getPublic,
  create,
  update,
  remove,
  listMine,
  approve,
} from "../../controllers/services.controller.js";

const router = Router();

// Public catalog
router.get("/", validate(listPublicSchema), listPublic);
router.get("/:id", validate(idParamSchema), getPublic);

// Counselor CRUD
router.get(
  "/me/mine",
  requireAuth,
  requireRole("counselor"),
  validate(listMineSchema),
  listMine
);
router.post(
  "/",
  requireAuth,
  requireRole("counselor"),
  validate(createServiceSchema),
  create
);
router.patch(
  "/:id",
  requireAuth,
  requireRole("counselor", "admin"),
  validate(updateServiceSchema),
  update
);
router.delete(
  "/:id",
  requireAuth,
  requireRole("counselor", "admin"),
  validate(idParamSchema),
  remove
);

// Admin approve/reject/activate
router.patch(
  "/:id/approve",
  requireAuth,
  requireRole("admin"),
  validate(adminApproveSchema),
  approve
);

export default router;
