import { z } from "zod";

export const adminListCounselorsSchema = z.object({
  query: z.object({
    status: z.enum(["pending", "approved", "rejected"]).optional(),
    q: z.string().trim().optional(),
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
    sort: z.enum(["recent","rating_desc","hr_asc","hr_desc"]).default("recent").optional(),
  }),
});

export const adminVerifyCounselorSchema = z.object({
  params: z.object({ id: z.string().min(10) }),
  body: z.object({
    action: z.enum(["approve","reject"]),
    reason: z.string().trim().max(1000).optional(),
  }),
});

export const adminGetCounselorSchema = z.object({
  params: z.object({ id: z.string().min(10) }),
});
