import { z } from 'zod';
import { AUDIT_ACTIONS } from '../constants/audit.js';
import { FINE_STATUSES, FINE_TYPES, LOAN_STATUSES } from '../constants/enums.js';
import { PAGINATION } from '../constants/limits.js';
import { compareDateStrings } from '../utils/date.js';
import { dateStringSchema, uuidSchema } from './common.js';

export const dashboardQuerySchema = z
  .object({
    range: z.enum(['7d', '30d', '12m']).default('30d'),
  })
  .strict();

export const loanReportQuerySchema = z
  .object({
    from: dateStringSchema,
    to: dateStringSchema,
    status: z.enum(LOAN_STATUSES).optional(),
    staffId: uuidSchema.optional(),
    export: z.enum(['csv']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict()
  .refine((data) => compareDateStrings(data.from, data.to) <= 0, {
    message: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir',
    path: ['to'],
  });

export const fineReportQuerySchema = z
  .object({
    from: dateStringSchema,
    to: dateStringSchema,
    status: z.enum(FINE_STATUSES).optional(),
    type: z.enum(FINE_TYPES).optional(),
    export: z.enum(['csv']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict()
  .refine((data) => compareDateStrings(data.from, data.to) <= 0, {
    message: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir',
    path: ['to'],
  });

export const auditLogQuerySchema = z
  .object({
    actorId: uuidSchema.optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    entityType: z.string().trim().max(60).optional(),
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
    { message: 'Tanggal awal harus lebih kecil atau sama dengan tanggal akhir', path: ['to'] },
  );

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
export type LoanReportQuery = z.infer<typeof loanReportQuerySchema>;
export type FineReportQuery = z.infer<typeof fineReportQuerySchema>;
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
