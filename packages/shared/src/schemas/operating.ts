import { z } from 'zod';
import { compareDateStrings } from '../utils/date.js';
import { dateStringSchema, timeStringSchema } from './common.js';

export const operatingHourItemSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    openTime: timeStringSchema,
    closeTime: timeStringSchema,
  })
  .strict()
  .refine(
    (item) => {
      if (item.isOpen) {
        return item.openTime < item.closeTime;
      }
      return true;
    },
    { error: 'Jam buka harus lebih awal daripada jam tutup', path: ['closeTime'] },
  );

export const updateOperatingHoursSchema = z
  .object({
    hours: z
      .array(operatingHourItemSchema)
      .length(7, 'Jadwal operasional harus memuat tepat 7 hari (0–6)')
      .refine(
        (items) => new Set(items.map((item) => item.dayOfWeek)).size === 7,
        'Setiap hari (0–6) harus unik dan lengkap',
      )
      .refine(
        (items) => items.some((item) => item.isOpen),
        'Minimal 1 hari operasional harus berstatus buka',
      ),
  })
  .strict();

export const createHolidaySchema = z
  .object({
    date: dateStringSchema,
    name: z
      .string()
      .trim()
      .min(2, 'Nama hari libur minimal 2 karakter')
      .max(120, 'Nama hari libur maksimal 120 karakter'),
    description: z
      .string()
      .trim()
      .max(500, 'Keterangan hari libur maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict();

export const listHolidaysQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.from && data.to) {
        return compareDateStrings(data.from, data.to) <= 0;
      }
      return true;
    },
    { error: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir', path: ['to'] },
  );

export type OperatingHourItemInput = z.infer<typeof operatingHourItemSchema>;
export type UpdateOperatingHoursInput = z.infer<typeof updateOperatingHoursSchema>;
export type CreateHolidayInput = z.infer<typeof createHolidaySchema>;
export type ListHolidaysQuery = z.infer<typeof listHolidaysQuerySchema>;
