import { z } from "zod";

export const searchAllSchema = z.object({
  query: z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    location: z.string().optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(50).default(10).optional(),
  }),
});
