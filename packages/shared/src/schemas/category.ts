import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field kategori harus diubah',
  });

export const listCategoriesQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
