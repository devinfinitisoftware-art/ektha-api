import {
  createReview,
  updateReview,
  deleteReview,
  listServiceReviews,
  listCounselorReviews,
  getMyReview,
} from "../services/reviews.service.js";

export async function postReview(req, res) {
  const { bookingId } = req.params;
  const { rating, comment, anonymous } = req.body;
  const review = await createReview({
    studentId: req.user._id,
    bookingId,
    rating,
    comment,
    anonymous,
  });
  res.status(201).json(review);
}

export async function patchReview(req, res) {
  const { bookingId, reviewId } = req.params;
  const { rating, comment, anonymous } = req.body;
  const updated = await updateReview({
    user: req.user,
    bookingId,
    reviewId,
    rating,
    comment,
    anonymous,
  });
  res.json(updated);
}

export async function removeReview(req, res) {
  const { bookingId, reviewId } = req.params;
  const out = await deleteReview({ user: req.user, bookingId, reviewId });
  res.json(out);
}

export async function getServiceReviews(req, res) {
  const { serviceId } = req.params;
  const { page = 1, limit = 20 } = req.query;
  const out = await listServiceReviews({
    serviceId,
    page: Number(page),
    limit: Number(limit),
  });
  res.json(out);
}

export async function getCounselorReviews(req, res) {
  const { counselorId } = req.params;
  const { page = 1, limit = 20 } = req.query;
  const out = await listCounselorReviews({
    counselorId,
    page: Number(page),
    limit: Number(limit),
  });
  res.json(out);
}

export async function getMyBookingReview(req, res) {
  const { bookingId } = req.params;
  const doc = await getMyReview({ studentId: req.user._id, bookingId });
  res.json({ review: doc });
}
