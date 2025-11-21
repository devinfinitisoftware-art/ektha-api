import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const searchSlotsSchema = z.object({
  body: z.object({
    counselorId: z.string().regex(objectIdRegex, "Invalid counselorId"),
    from: z.string().datetime(),
    to: z.string().datetime(),
    slotSizeMin: z.coerce.number().min(15).max(180).optional(),
  }),
});

export const createBookingSchema = z.object({
  body: z.object({
    counselorId: z.string().regex(
      objectIdRegex,
      "Invalid counselorId"
    ),
    serviceId: z.string().regex(
      objectIdRegex,
      "Invalid serviceId"
    ),
    start: z.string().datetime(),
    end: z.string().datetime(),
    timezone: z.string().default('UTC')
  })
});

export const idParamSchema = z.object({
  params: z.object({
    id: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id: must be 24-hex ObjectId'),
  }),
});

export const listMyBookingsSchema = z.object({
  query: z.object({
    role: z.enum(['student', 'counselor']).optional()
  })
});
