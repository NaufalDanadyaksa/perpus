import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';
import { booleanQuerySchema } from './common.js';

export const listNotificationsQuerySchema = z
  .object({
    unreadOnly: booleanQuerySchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict();

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
