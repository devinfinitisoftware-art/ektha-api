import { z } from "zod";

export const listPublicCounselorsSchema = z.object({
  query: z.object({
    q: z.string().trim().optional(), // text query
    ratingMin: z.coerce.number().min(0).max(5).optional(),
    hrMin: z.coerce.number().min(0).optional(), // hourly rate min
    hrMax: z.coerce.number().min(0).optional(), // hourly rate max
    subject: z.string().trim().optional(), // exact or regex match
    country: z.string().trim().optional(),
    state: z.string().trim().optional(),
    city: z.string().trim().optional(),
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
    sort: z
      .enum(["rating_desc", "price_asc", "price_desc", "recent"])
      .default("rating_desc")
      .optional(),
  }),
});

export const getPublicCounselorSchema = z.object({
  params: z.object({
    id: z.string().min(10),
  }),
});
