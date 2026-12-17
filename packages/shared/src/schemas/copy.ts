import { z } from 'zod';
import { COPY_STATUSES } from '../constants/enums.js';
import { MAX_BULK_COPIES, MAX_PRINT_LABELS, PAGINATION } from '../constants/limits.js';
import { dateStringSchema, uuidSchema } from './common.js';

export const addCopiesSchema = z
  .object({
    quantity: z
      .number()
      .int('Jumlah eksemplar harus berupa angka bulat')
      .min(1, 'Jumlah eksemplar minimal 1')
      .max(MAX_BULK_COPIES, `Jumlah eksemplar maksimal ${String(MAX_BULK_COPIES)}`),
    acquiredAt: dateStringSchema.nullable().optional(),
    conditionNotes: z
      .string()
      .trim()
      .max(500, 'Catatan kondisi maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict();

export const updateCopySchema = z
  .object({
    status: z.enum(['AVAILABLE', 'DAMAGED', 'LOST']).optional(),
    acquiredAt: dateStringSchema.nullable().optional(),
    conditionNotes: z
      .string()
      .trim()
      .max(500, 'Catatan kondisi maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu informasi eksemplar harus diubah',
  });

export const listCopiesQuerySchema = z
  .object({
    status: z.enum(COPY_STATUSES).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict();

export const printLabelsSchema = z
  .object({
    copyIds: z
      .array(uuidSchema)
      .min(1, 'Minimal 1 eksemplar harus dipilih')
      .max(MAX_PRINT_LABELS, `Maksimal ${String(MAX_PRINT_LABELS)} label sekali cetak`)
      .refine((ids) => new Set(ids).size === ids.length, 'Daftar eksemplar tidak boleh duplikat'),
  })
  .strict();

export const copyIdParamSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export type AddCopiesInput = z.infer<typeof addCopiesSchema>;
export type UpdateCopyInput = z.infer<typeof updateCopySchema>;
export type ListCopiesQuery = z.infer<typeof listCopiesQuerySchema>;
export type PrintLabelsInput = z.infer<typeof printLabelsSchema>;
export type CopyIdParam = z.infer<typeof copyIdParamSchema>;
