import { z } from "zod";

export const createServiceSchema = z.object({
  body: z.object({
    title: z.string().min(3),
    category: z.string().min(2),
    description: z.string().max(4000).optional(),
    basePrice: z.coerce.number().min(1),
    durationMin: z.coerce.number().min(15).max(240).default(60),
    location: z.string().optional(),
  }),
});

export const updateServiceSchema = z.object({
  params: z.object({ id: z.string() }),
  body: z.object({
    title: z.string().min(3).optional(),
    category: z.string().min(2).optional(),
    description: z.string().max(4000).optional(),
    basePrice: z.coerce.number().min(1).optional(),
    durationMin: z.coerce.number().min(15).max(240).optional(),
    location: z.string().optional(),
  }),
});

export const idParamSchema = z.object({
  params: z.object({ id: z.string() }),
});

export const listPublicSchema = z.object({
  query: z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    counselorId: z.string().optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    location: z.string().optional(),
    sort: z
      .enum(["price", "-price", "rating", "-rating", "new", "-new"])
      .default("new")
      .optional(),
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
  }),
});

export const listMineSchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
  }),
});

export const adminApproveSchema = z.object({
  params: z.object({ id: z.string() }),
  body: z.object({
    isActive: z.boolean().default(true),
    status: z.enum(["approved", "rejected"]).default("approved"),
  }),
});
