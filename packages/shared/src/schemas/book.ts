import { z } from 'zod';
import { MAX_BULK_COPIES, PAGINATION } from '../constants/limits.js';
import { csvUuidArraySchema, uuidSchema } from './common.js';

const MAX_PUBLISH_YEAR = new Date().getUTCFullYear() + 1;

export const bookCatalogQuerySchema = z
  .object({
    search: z.string().trim().max(150).optional(),
    categoryIds: csvUuidArraySchema.optional(),
    rackId: uuidSchema.optional(),
    availability: z.enum(['all', 'available']).default('all'),
    yearFrom: z.coerce.number().int().min(1000).max(MAX_PUBLISH_YEAR).optional(),
    yearTo: z.coerce.number().int().min(1000).max(MAX_PUBLISH_YEAR).optional(),
    sort: z.enum(['newest', 'title', 'rating', 'popular']).default('newest'),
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
      if (data.yearFrom !== undefined && data.yearTo !== undefined) {
        return data.yearFrom <= data.yearTo;
      }
      return true;
    },
    { message: 'Tahun awal harus lebih kecil atau sama dengan tahun akhir', path: ['yearTo'] },
  );

const bookBaseFields = {
  title: z.string().trim().min(1, 'Judul buku wajib diisi').max(255),
  author: z.string().trim().min(1, 'Nama penulis wajib diisi').max(150),
  publisher: z.string().trim().max(150).nullable().optional(),
  publishYear: z.number().int().min(1000).max(MAX_PUBLISH_YEAR).nullable().optional(),
  isbn: z
    .string()
    .trim()
    .regex(/^[0-9Xx-]{10,17}$/, 'Format ISBN tidak valid')
    .nullable()
    .optional(),
  synopsis: z.string().trim().max(5000).nullable().optional(),
  pages: z.number().int().min(1).max(10000).nullable().optional(),
  language: z.string().trim().min(1).max(50).default('Indonesia'),
  rackId: uuidSchema.nullable().optional(),
  categoryIds: z
    .array(uuidSchema)
    .max(10, 'Maksimal 10 kategori per buku')
    .refine((ids) => new Set(ids).size === ids.length, 'Daftar kategori tidak boleh duplikat')
    .default([]),
};

export const createBookSchema = z
  .object({
    ...bookBaseFields,
    initialCopies: z.number().int().min(0).max(MAX_BULK_COPIES).default(0),
  })
  .strict();

export const updateBookSchema = z
  .object({
    title: bookBaseFields.title.optional(),
    author: bookBaseFields.author.optional(),
    publisher: bookBaseFields.publisher,
    publishYear: bookBaseFields.publishYear,
    isbn: bookBaseFields.isbn,
    synopsis: bookBaseFields.synopsis,
    pages: bookBaseFields.pages,
    language: z.string().trim().min(1).max(50).optional(),
    rackId: bookBaseFields.rackId,
    categoryIds: z
      .array(uuidSchema)
      .max(10, 'Maksimal 10 kategori per buku')
      .refine((ids) => new Set(ids).size === ids.length, 'Daftar kategori tidak boleh duplikat')
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field buku harus diubah',
  });

export type BookCatalogQueryInput = z.input<typeof bookCatalogQuerySchema>;
export type BookCatalogQuery = z.infer<typeof bookCatalogQuerySchema>;
export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;
