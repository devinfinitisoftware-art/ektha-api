import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const listPublicBlogsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(9),
    category: z.string().max(100).optional(),
    tag: z.string().max(50).optional(),
    q: z.string().max(200).optional(),
    sort: z.enum(["new", "old"]).default("new"),
  }),
});

export const getBlogSchema = z.object({
  params: z.object({
    slugOrId: z.string().min(1),
  }),
});

export const adminListBlogsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(["draft", "published"]).optional(),
    category: z.string().max(100).optional(),
    tag: z.string().max(50).optional(),
    q: z.string().max(200).optional(),
    sort: z.enum(["new", "old"]).default("new"),
  }),
});

export const createBlogSchema = z.object({
  body: z.object({
    title: z.string().max(200),
    slug: z.string().max(200).optional(),
    excerpt: z.string().max(500).nullish(),
    content: z.string(),
    readMinutes: z.coerce.number().int().min(1).max(60).optional(),
    category: z.string().max(100).nullish(),
    tags: z.array(z.string().max(50)).default([]),
    heroImageUrl: z
      .string()
      .url()
      .or(z.literal(""))
      .or(z.null())
      .optional(),
    heroImageAlt: z.string().max(200).nullish(),
    status: z.enum(["draft", "published"]).default("draft"),
    publishedAt: z.coerce.date().optional(),
    seoTitle: z.string().max(200).nullish(),
    seoDescription: z.string().max(300).nullish(),
  }),
});

export const updateBlogSchema = z
  .object({
    params: z.object({
      id: z.string().regex(objectIdRegex, "Invalid id: must be 24-hex ObjectId"),
    }),
    body: z.object({
      title: z.string().max(200).optional(),
      slug: z.string().max(200).optional(),
      excerpt: z.string().max(500).nullish(),
      content: z.string().optional(),
      readMinutes: z.coerce.number().int().min(1).max(60).optional(),
      category: z.string().max(100).nullish(),
      tags: z.array(z.string().max(50)).optional(),
      heroImageUrl: z
        .string()
        .url()
        .or(z.literal(""))
        .or(z.null())
        .optional(),
      heroImageAlt: z.string().max(200).nullish(),
      status: z.enum(["draft", "published"]).optional(),
      publishedAt: z.coerce.date().optional(),
      seoTitle: z.string().max(200).nullish(),
      seoDescription: z.string().max(300).nullish(),
    }),
    file: z.any().optional(),
  })
  .refine(
    (data) =>
      data.file ||
      Object.values(data.body).some((value) => value !== undefined),
    { path: ["body"], message: "At least one field must be provided" }
  );

export const idParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid id: must be 24-hex ObjectId"),
  }),
});
