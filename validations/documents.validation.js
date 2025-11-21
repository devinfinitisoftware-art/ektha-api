import { z } from "zod";

export const shareDocSchema = z.object({
  params: z.object({ bookingId: z.string().min(10) }),
  body: z.object({
    url: z.string().url(),
    s3Key: z.string().min(3).optional(),
    title: z.string().trim().max(256).optional(),
    mimeType: z.string().trim().optional(),
    sizeBytes: z.coerce.number().int().min(0).optional(),
  }),
});

export const listDocsSchema = z.object({
  params: z.object({ bookingId: z.string().min(10) }),
});

export const feedbackSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
    docId: z.string().min(10),
  }),
  body: z.object({
    note: z.string().trim().min(1).max(4000),
    annotatedUrl: z.string().url().optional(),
  }),
});

export const unshareSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
    docId: z.string().min(10),
  }),
});

export const myDocsSchema = z.object({
  query: z.object({
    page: z.coerce.number().min(1).default(1).optional(),
    limit: z.coerce.number().min(1).max(100).default(20).optional(),
  }),
});
