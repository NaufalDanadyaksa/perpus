import { z } from 'zod';
import { configureZodLocale } from '../errors/validation-messages.js';

configureZodLocale();

export const systemSettingsSchema = z
  .object({
    libraryName: z
      .string()
      .trim()
      .min(2, 'Nama perpustakaan minimal 2 karakter')
      .max(120, 'Nama perpustakaan maksimal 120 karakter'),
    libraryAddress: z.string().trim().max(255, 'Alamat perpustakaan maksimal 255 karakter'),
    maxBooksPerMember: z
      .number()
      .int('Batas maksimal buku harus berupa angka bulat')
      .min(1, 'Maksimal buku per member minimal 1')
      .max(20, 'Maksimal buku per member paling banyak 20'),
    loanDurationDays: z
      .number()
      .int('Durasi pinjam harus berupa angka bulat')
      .min(1, 'Durasi pinjam minimal 1 hari')
      .max(60, 'Durasi pinjam maksimal 60 hari'),
    maxRenewals: z
      .number()
      .int('Batas perpanjangan harus berupa angka bulat')
      .min(0, 'Batas perpanjangan minimal 0')
      .max(10, 'Batas perpanjangan maksimal 10 kali'),
    renewalDurationDays: z
      .number()
      .int('Durasi perpanjangan harus berupa angka bulat')
      .min(1, 'Durasi perpanjangan minimal 1 hari')
      .max(60, 'Durasi perpanjangan maksimal 60 hari'),
    lateFinePerDay: z
      .number()
      .int('Tarif denda harian harus berupa angka bulat')
      .min(0, 'Tarif denda harian tidak boleh negatif')
      .max(1_000_000, 'Tarif denda harian maksimal Rp 1.000.000'),
    damagedFineDefault: z
      .number()
      .int('Nominal denda rusak harus berupa angka bulat')
      .min(0, 'Nominal denda rusak tidak boleh negatif')
      .max(10_000_000, 'Nominal denda rusak maksimal Rp 10.000.000'),
    lostFineDefault: z
      .number()
      .int('Nominal denda hilang harus berupa angka bulat')
      .min(0, 'Nominal denda hilang tidak boleh negatif')
      .max(10_000_000, 'Nominal denda hilang maksimal Rp 10.000.000'),
    aiChatEnabled: z.boolean({
      error: 'Status Asisten Sastra harus berupa aktif atau nonaktif',
    }),
  })
  .strict();

export const updateSettingsSchema = systemSettingsSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: 'Minimal satu pengaturan harus diubah',
  });

export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
