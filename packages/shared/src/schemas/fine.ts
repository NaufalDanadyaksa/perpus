import { z } from 'zod';
import { FINE_STATUSES, FINE_TYPES } from '../constants/enums.js';
import { PAGINATION } from '../constants/limits.js';
import { compareDateStrings } from '../utils/date.js';
import { dateStringSchema, uuidSchema } from './common.js';

export const listFinesQuerySchema = z
  .object({
    status: z.enum(FINE_STATUSES).optional(),
    type: z.enum(FINE_TYPES).optional(),
    memberId: uuidSchema.optional(),
    search: z.string().trim().max(100).optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict()
  .refine(
    (data) => {
      if (data.from && data.to) {
        return compareDateStrings(data.from, data.to) <= 0;
      }
      return true;
    },
    { message: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir', path: ['to'] },
  );

export const waiveFineSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'Alasan pembebasan denda minimal 5 karakter')
      .max(500, 'Alasan pembebasan denda maksimal 500 karakter'),
  })
  .strict();

export type ListFinesQuery = z.infer<typeof listFinesQuerySchema>;
export type WaiveFineInput = z.infer<typeof waiveFineSchema>;
