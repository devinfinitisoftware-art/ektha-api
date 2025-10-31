import { z } from 'zod';

export const upsertAvailabilitySchema = z.object({
  body: z.object({
    slotSizeMin: z.coerce.number().min(15).max(180).optional(),
    weekly: z
      .array(
        z.object({
          dow: z.coerce.number().min(0).max(6),
          startMin: z.coerce.number().min(0).max(1439),
          endMin: z.coerce.number().min(1).max(1440),
          tz: z.string().optional()
        })
      )
      .max(70)
      .optional()
  })
});

export const getCounselorAvailabilitySchema = z.object({
  params: z.object({ id: z.string() })
});
