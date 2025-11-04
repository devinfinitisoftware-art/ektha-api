import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import {
  createReviewSchema,
  updateReviewSchema,
  deleteReviewSchema,
  listByServiceSchema,
  listByCounselorSchema,
  getMyReviewSchema,
} from "../../validations/reviews.validation.js";
import {
  postReview,
  patchReview,
  removeReview,
  getServiceReviews,
  getCounselorReviews,
  getMyBookingReview,
} from "../../controllers/reviews.controller.js";

const router = Router();

// student creates a review for a completed booking
router.post(
  "/bookings/:bookingId/reviews",
  requireAuth,
  validate(createReviewSchema),
  postReview
);

// student updates own review (or admin)
router.patch(
  "/bookings/:bookingId/reviews/:reviewId",
  requireAuth,
  validate(updateReviewSchema),
  patchReview
);

// student deletes own review (or admin)
router.delete(
  "/bookings/:bookingId/reviews/:reviewId",
  requireAuth,
  validate(deleteReviewSchema),
  removeReview
);

// get my review for a booking (student)
router.get(
  "/bookings/:bookingId/reviews/me",
  requireAuth,
  validate(getMyReviewSchema),
  getMyBookingReview
);

// public lists
router.get(
  "/reviews/service/:serviceId",
  validate(listByServiceSchema),
  getServiceReviews
);

router.get(
  "/reviews/counselor/:counselorId",
  validate(listByCounselorSchema),
  getCounselorReviews
);

export default router;
