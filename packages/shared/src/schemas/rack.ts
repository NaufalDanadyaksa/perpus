import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';
import { booleanQuerySchema } from './common.js';

export const createRackSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Kode rak wajib diisi')
      .max(30, 'Kode rak maksimal 30 karakter'),
    name: z
      .string()
      .trim()
      .min(2, 'Nama rak minimal 2 karakter')
      .max(100, 'Nama rak maksimal 100 karakter'),
    location: z
      .string('Lokasi fisik rak wajib diisi')
      .trim()
      .min(1, 'Lokasi fisik rak wajib diisi')
      .max(150, 'Lokasi fisik maksimal 150 karakter'),
  })
  .strict();

export const updateRackSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Kode rak wajib diisi')
      .max(30, 'Kode rak maksimal 30 karakter')
      .optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Nama rak minimal 2 karakter')
      .max(100, 'Nama rak maksimal 100 karakter')
      .optional(),
    location: z
      .string('Lokasi fisik rak wajib diisi')
      .trim()
      .min(1, 'Lokasi fisik rak wajib diisi')
      .max(150, 'Lokasi fisik maksimal 150 karakter')
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu informasi rak harus diubah',
  });

export const listRacksQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    all: booleanQuerySchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).optional(),
  })
  .strict();

export type CreateRackInput = z.infer<typeof createRackSchema>;
export type UpdateRackInput = z.infer<typeof updateRackSchema>;
export type ListRacksQuery = z.infer<typeof listRacksQuerySchema>;
