import { z } from 'zod';
import { LOAN_STATUSES, RETURN_CONDITIONS } from '../constants/enums.js';
import { MAX_BORROW_PER_TX, PAGINATION } from '../constants/limits.js';
import { compareDateStrings } from '../utils/date.js';
import { booleanQuerySchema, dateStringSchema, qrCodeSchema, uuidSchema } from './common.js';

export const borrowSchema = z
  .object({
    memberId: uuidSchema,
    bookCopyIds: z
      .array(uuidSchema)
      .min(1, 'Minimal 1 eksemplar buku harus dipilih')
      .max(MAX_BORROW_PER_TX, `Maksimal ${String(MAX_BORROW_PER_TX)} eksemplar per transaksi`)
      .refine((ids) => new Set(ids).size === ids.length, 'Daftar eksemplar tidak boleh duplikat'),
  })
  .strict();

export const returnSchema = z
  .object({
    condition: z.enum(RETURN_CONDITIONS),
    notes: z
      .string()
      .trim()
      .max(500, 'Catatan pengembalian maksimal 500 karakter')
      .nullable()
      .optional(),
    extraFineAmount: z
      .number()
      .int('Nominal denda tambahan harus berupa angka bulat')
      .min(0, 'Nominal denda tambahan tidak boleh negatif')
      .max(10_000_000, 'Nominal denda tambahan maksimal Rp 10.000.000')
      .optional(),
    payFinesNow: z.boolean().default(false),
  })
  .strict();

export const listLoansQuerySchema = z
  .object({
    status: z.enum(LOAN_STATUSES).optional(),
    overdue: booleanQuerySchema.optional(),
    memberId: uuidSchema.optional(),
    search: z.string().trim().max(100).optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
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

export const loanIdParamSchema = z
  .object({
    loanId: uuidSchema,
  })
  .strict();

export const copyQrParamSchema = z
  .object({
    copyQrCode: qrCodeSchema,
  })
  .strict();

export type BorrowInput = z.infer<typeof borrowSchema>;
export type ReturnInput = z.infer<typeof returnSchema>;
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;
export type LoanIdParam = z.infer<typeof loanIdParamSchema>;
export type CopyQrParam = z.infer<typeof copyQrParamSchema>;
