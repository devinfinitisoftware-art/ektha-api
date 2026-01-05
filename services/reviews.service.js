import mongoose from "mongoose";
import { Review } from "../models/Review.js";
import { Booking } from "../models/Booking.js";
import { Service as Svc } from "../models/Service.js";
import { User } from "../models/User.js";
import { bus, EVENTS } from "../utils/events.js";

/** Ensure booking exists, belongs to student, and is completed */
async function assertReviewable(studentId, bookingId) {
  const b = await Booking.findById(bookingId)
    .select("studentId counselorId serviceId status")
    .lean();
  if (!b)
    throw { status: 404, code: "NOT_FOUND", message: "Booking not found" };
  if (String(b.studentId) !== String(studentId))
    throw { status: 403, code: "FORBIDDEN", message: "Not your booking" };
  if (b.status !== "completed")
    throw {
      status: 400,
      code: "NOT_COMPLETED",
      message: "Can review only after completion",
    };
  return b;
}

/** Atomic aggregate update (Mongo 4.2+ pipeline updates) */
async function applyAggregateOnService(
  serviceId,
  { countDelta = 0, sumDelta = 0 }
) {
  await Svc.updateOne({ _id: serviceId }, [
    {
      $set: {
        ratingCount: {
          $max: [0, { $add: [{ $ifNull: ["$ratingCount", 0] }, countDelta] }],
        },
        ratingSum: {
          $max: [0, { $add: [{ $ifNull: ["$ratingSum", 0] }, sumDelta] }],
        },
      },
    },
    {
      $set: {
        ratingAvg: {
          $round: [
            {
              $cond: [
                { $gt: ["$ratingCount", 0] },
                { $divide: ["$ratingSum", "$ratingCount"] },
                0,
              ],
            },
            2,
          ],
        },
      },
    },
  ]);
}

async function applyAggregateOnCounselor(
  counselorId,
  { countDelta = 0, sumDelta = 0 }
) {
  await User.updateOne({ _id: counselorId, role: "counselor" }, [
    {
      $set: {
        ratingCount: {
          $max: [0, { $add: [{ $ifNull: ["$ratingCount", 0] }, countDelta] }],
        },
        ratingSum: {
          $max: [0, { $add: [{ $ifNull: ["$ratingSum", 0] }, sumDelta] }],
        },
      },
    },
    {
      $set: {
        ratingAvg: {
          $round: [
            {
              $cond: [
                { $gt: ["$ratingCount", 0] },
                { $divide: ["$ratingSum", "$ratingCount"] },
                0,
              ],
            },
            2,
          ],
        },
      },
    },
  ]);
}

/** Create review (one per booking, student only) */
export async function createReview({
  studentId,
  bookingId,
  rating,
  comment = "",
  anonymous = false,
}) {
  const b = await assertReviewable(studentId, bookingId);

  // Unique by bookingId+studentId enforced in model; check soft first
  const exists = await Review.findOne({ bookingId, studentId })
    .select("_id")
    .lean();
  if (exists)
    throw {
      status: 409,
      code: "ALREADY_REVIEWED",
      message: "You already reviewed this booking",
    };

  const doc = await Review.create({
    bookingId,
    studentId,
    counselorId: b.counselorId,
    serviceId: b.serviceId,
    rating,
    comment: comment?.trim() || "",
    anonymous: !!anonymous,
  });

  // update aggregates
  await Promise.all([
    applyAggregateOnService(b.serviceId, { countDelta: 1, sumDelta: rating }),
    applyAggregateOnCounselor(b.counselorId, {
      countDelta: 1,
      sumDelta: rating,
    }),
  ]);

  // notify counselor
  queueMicrotask(() =>
    bus.emit(EVENTS.REVIEW_POSTED, {
      counselorId: b.counselorId.toString(),
      rating,
      comment: comment?.trim() || "",
    })
  );

  return doc.toObject();
}

/** Update review (student or admin). Adjust aggregates by delta. */
export async function updateReview({
  user,
  bookingId,
  reviewId,
  rating,
  comment,
  anonymous,
}) {
  const r = await Review.findById(reviewId);
  if (!r) throw { status: 404, code: "NOT_FOUND", message: "Review not found" };
  if (String(r.bookingId) !== String(bookingId))
    throw {
      status: 400,
      code: "MISMATCH",
      message: "Review does not belong to booking",
    };

  const isOwner = String(r.studentId) === String(user._id);
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) throw { status: 403, code: "FORBIDDEN" };

  const updates = {};
  let sumDelta = 0;

  if (
    typeof rating === "number" &&
    rating >= 1 &&
    rating <= 5 &&
    rating !== r.rating
  ) {
    sumDelta = rating - r.rating;
    updates.rating = rating;
  }
  if (typeof comment === "string") updates.comment = comment.trim();
  if (typeof anonymous === "boolean") updates.anonymous = anonymous;

  if (!Object.keys(updates).length) return r.toObject();

  await Review.updateOne({ _id: reviewId }, { $set: updates });

  if (sumDelta !== 0) {
    await Promise.all([
      applyAggregateOnService(r.serviceId, { sumDelta }),
      applyAggregateOnCounselor(r.counselorId, { sumDelta }),
    ]);
  }

  const fresh = await Review.findById(reviewId).lean();
  return fresh;
}

/** Delete review (student or admin). Aggregates decrement. */
export async function deleteReview({ user, bookingId, reviewId }) {
  const r = await Review.findById(reviewId);
  if (!r) throw { status: 404, code: "NOT_FOUND" };
  if (String(r.bookingId) !== String(bookingId))
    throw {
      status: 400,
      code: "MISMATCH",
      message: "Review does not belong to booking",
    };

  const isOwner = String(r.studentId) === String(user._id);
  const isAdmin = user.role === "admin";
  if (!isOwner && !isAdmin) throw { status: 403, code: "FORBIDDEN" };

  await Review.deleteOne({ _id: reviewId });

  await Promise.all([
    applyAggregateOnService(r.serviceId, {
      countDelta: -1,
      sumDelta: -r.rating,
    }),
    applyAggregateOnCounselor(r.counselorId, {
      countDelta: -1,
      sumDelta: -r.rating,
    }),
  ]);

  return { ok: true };
}

/** List reviews for a service (public) */
export async function listServiceReviews({ serviceId, page = 1, limit = 20 }) {
  const skip = (page - 1) * limit;
  const [items, total, svc] = await Promise.all([
    Review.find({ serviceId })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .select({
        rating: 1,
        comment: 1,
        anonymous: 1,
        createdAt: 1,
        studentId: 1,
      })
      .lean(),
    Review.countDocuments({ serviceId }),
    Svc.findById(serviceId).select({ ratingAvg: 1, ratingCount: 1 }).lean(),
  ]);
  return {
    items,
    total,
    page,
    limit,
    rating: svc
      ? { avg: svc.ratingAvg, count: svc.ratingCount }
      : { avg: 0, count: 0 },
  };
}

/** List reviews for a counselor (public) */
export async function listCounselorReviews({
  counselorId,
  page = 1,
  limit = 20,
}) {
  const skip = (page - 1) * limit;
  const [items, total, counselor] = await Promise.all([
    Review.find({ counselorId })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .select({
        rating: 1,
        comment: 1,
        anonymous: 1,
        createdAt: 1,
        studentId: 1,
        serviceId: 1,
      })
       .populate({
        path: "studentId",        
        select: "fullName avatarUrl email",
      })
      .lean(),
    Review.countDocuments({ counselorId }),
    User.findById(counselorId).select({ ratingAvg: 1, ratingCount: 1 }).lean(),
  ]);
  return {
    items,
    total,
    page,
    limit,
    rating: counselor
      ? { avg: counselor.ratingAvg, count: counselor.ratingCount }
      : { avg: 0, count: 0 },
  };
}

/** Get my review for a booking (student) */
export async function getMyReview({ studentId, bookingId }) {
  const doc = await Review.findOne({ bookingId, studentId }).lean();
  return doc || null;
}
