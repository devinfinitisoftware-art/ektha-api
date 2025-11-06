import { z } from "zod";

export const getMyVerificationSchema = z.object({});

export const addDocSchema = z.object({
  body: z.object({
    kind: z
      .enum(["license", "certification", "degree", "other"])
      .default("license"),
    name: z.string().trim().min(2).max(120),
    url: z.string().url(),
  }),
});

export const removeDocSchema = z.object({
  body: z.object({
    url: z.string().url(),
  }),
});

export const submitVerificationSchema = z.object({
  body: z.object({
    // optional: force true to confirm they’re ready
    confirm: z.boolean().optional(),
  }),
});
