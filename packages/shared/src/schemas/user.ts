import { z } from 'zod';
import { ROLES, USER_STATUSES } from '../constants/enums.js';
import { PAGINATION } from '../constants/limits.js';
import { uuidSchema } from './common.js';

export const listUsersQuerySchema = z
  .object({
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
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

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
    email: z.string().trim().toLowerCase().email('Format email tidak valid').max(150),
    password: z.string().min(8, 'Password minimal 8 karakter').max(72),
    role: z.enum(ROLES),
    phone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120).optional(),
    email: z.string().trim().toLowerCase().email('Format email tidak valid').max(150).optional(),
    role: z.enum(ROLES).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    address: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diubah',
  });

export const updateUserStatusSchema = z
  .object({
    status: z.enum(USER_STATUSES),
    reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.status === 'SUSPENDED') {
        return typeof data.reason === 'string' && data.reason.length >= 5;
      }
      return true;
    },
    {
      message: 'Alasan penangguhan wajib diisi minimal 5 karakter',
      path: ['reason'],
    },
  );

export const userIdParamSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UserIdParam = z.infer<typeof userIdParamSchema>;
