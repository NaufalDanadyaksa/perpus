import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';

export const createRackSchema = z
  .object({
    code: z.string().trim().min(1, 'Kode rak wajib diisi').max(30),
    name: z.string().trim().min(2, 'Nama rak minimal 2 karakter').max(100),
    location: z.string().trim().max(150).optional(),
  })
  .strict();

export const updateRackSchema = z
  .object({
    code: z.string().trim().min(1, 'Kode rak wajib diisi').max(30).optional(),
    name: z.string().trim().min(2, 'Nama rak minimal 2 karakter').max(100).optional(),
    location: z.string().trim().max(150).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field rak harus diubah',
  });

export const listRacksQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).optional(),
  })
  .strict();

export type CreateRackInput = z.infer<typeof createRackSchema>;
export type UpdateRackInput = z.infer<typeof updateRackSchema>;
export type ListRacksQuery = z.infer<typeof listRacksQuerySchema>;
