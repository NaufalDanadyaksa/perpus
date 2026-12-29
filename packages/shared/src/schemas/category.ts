import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';
import { booleanQuerySchema } from './common.js';

export const createCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama kategori minimal 2 karakter')
      .max(100, 'Nama kategori maksimal 100 karakter'),
    description: z
      .string()
      .trim()
      .max(500, 'Deskripsi kategori maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama kategori minimal 2 karakter')
      .max(100, 'Nama kategori maksimal 100 karakter')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Deskripsi kategori maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu informasi kategori harus diubah',
  });

export const listCategoriesQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    all: booleanQuerySchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
