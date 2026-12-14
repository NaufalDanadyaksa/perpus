import { z } from 'zod';

export const systemSettingsSchema = z
  .object({
    libraryName: z.string().trim().min(2, 'Nama perpustakaan minimal 2 karakter').max(120),
    libraryAddress: z.string().trim().max(255),
    maxBooksPerMember: z.number().int().min(1).max(20),
    loanDurationDays: z.number().int().min(1).max(60),
    maxRenewals: z.number().int().min(0).max(10),
    renewalDurationDays: z.number().int().min(1).max(60),
    lateFinePerDay: z.number().int().min(0).max(1_000_000),
    damagedFineDefault: z.number().int().min(0).max(10_000_000),
    lostFineDefault: z.number().int().min(0).max(10_000_000),
  })
  .strict();

export const updateSettingsSchema = systemSettingsSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu pengaturan harus diubah',
  });

export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
