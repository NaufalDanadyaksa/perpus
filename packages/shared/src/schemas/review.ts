import { z } from 'zod';
import { PAGINATION, REVIEW_COMMENT_MAX } from '../constants/limits.js';
import { booleanQuerySchema } from './common.js';

export const upsertReviewSchema = z
  .object({
    rating: z
      .number()
      .int('Rating harus berupa angka bulat 1 sampai 5')
      .min(1, 'Rating minimal 1 bintang')
      .max(5, 'Rating maksimal 5 bintang'),
    comment: z
      .string()
      .trim()
      .max(REVIEW_COMMENT_MAX, `Komentar maksimal ${String(REVIEW_COMMENT_MAX)} karakter`)
      .nullable()
      .optional(),
  })
  .strict();

export const moderateReviewSchema = z
  .object({
    isHidden: z.boolean(),
    reason: z
      .string()
      .trim()
      .max(500, 'Alasan penyembunyian maksimal 500 karakter')
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.isHidden) {
        return typeof data.reason === 'string' && data.reason.length >= 3;
      }
      return true;
    },
    {
      error: 'Alasan penyembunyian ulasan wajib diisi minimal 3 karakter',
      path: ['reason'],
    },
  );

export const listReviewsQuerySchema = z
  .object({
    includeHidden: booleanQuerySchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
  })
  .strict();

export const listAdminReviewsQuerySchema = z
  .object({
    isHidden: booleanQuerySchema.optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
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

export type UpsertReviewInput = z.infer<typeof upsertReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuerySchema>;
