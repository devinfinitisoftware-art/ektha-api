import { z } from "zod";

export const createReviewSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
  }),
  body: z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional(),
    anonymous: z.boolean().optional(),
  }),
});

export const updateReviewSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
    reviewId: z.string().min(10),
  }),
  body: z
    .object({
      rating: z.coerce.number().int().min(1).max(5).optional(),
      comment: z.string().trim().max(2000).optional(),
      anonymous: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, {
      message: "No changes provided",
    }),
});

export const deleteReviewSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
    reviewId: z.string().min(10),
  }),
});

export const listByServiceSchema = z.object({
  params: z.object({ serviceId: z.string().min(10) }),
  query: z.object({
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
  }),
});

export const listByCounselorSchema = z.object({
  params: z.object({ counselorId: z.string().min(10) }),
  query: z.object({
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
  }),
});

export const getMyReviewSchema = z.object({
  params: z.object({ bookingId: z.string().min(10) }),
});
