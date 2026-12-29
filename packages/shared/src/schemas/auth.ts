import { z } from 'zod';
import { emailSchema } from './common.js';

const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .max(72, 'Password maksimal 72 karakter');

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama minimal 2 karakter')
      .max(120, 'Nama maksimal 120 karakter'),
    email: emailSchema,
    password: passwordSchema,
    phone: z.string().trim().max(30, 'Nomor telepon maksimal 30 karakter').nullable().optional(),
    address: z.string().trim().max(500, 'Alamat maksimal 500 karakter').nullable().optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password wajib diisi').max(72, 'Password maksimal 72 karakter'),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama minimal 2 karakter')
      .max(120, 'Nama maksimal 120 karakter')
      .optional(),
    phone: z.string().trim().max(30, 'Nomor telepon maksimal 30 karakter').nullable().optional(),
    address: z.string().trim().max(500, 'Alamat maksimal 500 karakter').nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu informasi profil harus diubah',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Password saat ini wajib diisi')
      .max(72, 'Password maksimal 72 karakter'),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((data) => data.newPassword !== data.currentPassword, {
    error: 'Password baru tidak boleh sama dengan password saat ini',
    path: ['newPassword'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
