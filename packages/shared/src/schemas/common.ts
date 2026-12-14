import { z } from 'zod';
import { PAGINATION } from '../constants/limits.js';
import { QR_CODE_REGEX } from '../constants/qr.js';
import { compareDateStrings, isDateString } from '../utils/date.js';

export const uuidSchema = z.uuid('Format UUID tidak valid');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(150, 'Email maksimal 150 karakter')
  .pipe(z.email('Format email tidak valid'));

export const qrCodeSchema = z.string().regex(QR_CODE_REGEX, 'Kode QR harus 5 karakter alfanumerik');

export const dateStringSchema = z
  .string()
  .refine(isDateString, 'Tanggal harus berformat YYYY-MM-DD yang valid');

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Waktu harus berformat HH:mm (00:00–23:59)');

export const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict();

export const dateRangeQuerySchema = z
  .object({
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

export const idParamSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => (typeof val === 'boolean' ? val : val === 'true'));

export const csvUuidArraySchema = z
  .union([z.string(), z.array(z.string())])
  .transform((val) => {
    const raw = Array.isArray(val) ? val : val.split(',');
    return raw.map((item) => item.trim()).filter((item) => item.length > 0);
  })
  .pipe(z.array(uuidSchema));

export type PaginationQueryInput = z.input<typeof paginationQuerySchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;
export type IdParam = z.infer<typeof idParamSchema>;
