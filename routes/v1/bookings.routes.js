import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/role.js";
import { validate } from "../../middleware/validate.js";
import {
  searchSlotsSchema,
  createBookingSchema,
  idParamSchema,
  listMyBookingsSchema,
} from "../../validations/bookings.validation.js";
import {
  searchSlots,
  create,
  createInstant,
  myBookings,
  complete,
  cancel,
  getById,
  recreateGoogleMeet,
  approve,
  reject,
} from "../../controllers/bookings.controller.js";

const router = Router();

// Find open time slots in a date range
router.post(
  "/availability/search",
  requireAuth,
  validate(searchSlotsSchema),
  searchSlots
);

// Create booking (student only)
router.post(
  "/",
  requireAuth,
  requireRole("student"),
  validate(createBookingSchema),
  create
);

router.post("/instant", requireAuth, requireRole("student"), createInstant);

// Counselor approves a pending booking
router.post(
  "/:id([0-9a-fA-F]{24})/approve",
  requireAuth,
  requireRole("counselor", "admin"),
  validate(idParamSchema),
  approve
);

// Counselor rejects a pending booking
router.post(
  "/:id([0-9a-fA-F]{24})/reject",
  requireAuth,
  requireRole("counselor", "admin"),
  validate(idParamSchema),
  reject
);

// My bookings (student/counselor)
router.get("/me", requireAuth, validate(listMyBookingsSchema), myBookings);

// Mark session complete (capture payment)
router.post(
  "/:id([0-9a-fA-F]{24})/complete",
  requireAuth,
  validate(idParamSchema),
  complete
);

// Cancel booking (refund policy inside)
router.post(
  "/:id([0-9a-fA-F]{24})/cancel",
  requireAuth,
  validate(idParamSchema),
  cancel
);

// Get booking by id
router.get(
  "/:id([0-9a-fA-F]{24})",
  requireAuth,
  validate(idParamSchema),
  getById
);

// Recreate/attach Google Meet to booking
router.post(
  "/:id([0-9a-fA-F]{24})/meet/recreate",
  requireAuth,
  validate(idParamSchema),
  recreateGoogleMeet
);

export default router;
