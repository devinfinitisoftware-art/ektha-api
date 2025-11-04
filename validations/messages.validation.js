import { z } from "zod";

export const idParamSchema = z.object({
  params: z.object({
    bookingId: z.string().min(10),
  }),
});

export const listQuerySchema = z.object({
  query: z.object({
    limit: z.coerce.number().min(1).max(200).default(50).optional(),
    cursor: z.string().optional(),
  }),
});

export const sendMessageSchema = z.object({
  params: z.object({ bookingId: z.string().min(10) }),
  body: z.object({
    text: z.string().trim().min(1).max(4000),
    attachments: z.array(z.string().url()).max(3).optional(),
  }),
});

export const readAckSchema = z.object({
  params: z.object({ bookingId: z.string().min(10) }),
  body: z
    .object({
      at: z.string().datetime().optional(), // ISO; default now
    })
    .optional(),
});
