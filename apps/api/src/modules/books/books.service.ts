import type {
  BookCatalogQuery,
  BookDetailCopyDto,
  BookDetailDto,
  BookListItemDto,
  CreateBookInput,
  PaginatedMeta,
  UpdateBookInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { deleteCoverFile, deleteUploadedFile } from '../../lib/files.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { recordAudit } from '../audit-logs/audit.service.js';
import { generateUniqueQrCodes } from '../qr/qr-code.service.js';
import { computeCopiesSummary, toReviewDto } from './books.mapper.js';
import * as booksRepo from './books.repository.js';

async function validateBookReferences(
  rackId: string | null | undefined,
  categoryIds: string[] | undefined,
): Promise<void> {
  const checks: Array<Promise<void>> = [];

  if (rackId) {
    checks.push(
      prisma.rack.count({ where: { id: rackId } }).then((count) => {
        if (count === 0) {
          throw new AppError('NOT_FOUND', 'Rak yang dipilih tidak ditemukan');
        }
      }),
    );
  }

  if (categoryIds && categoryIds.length > 0) {
    checks.push(
      prisma.category.count({ where: { id: { in: categoryIds } } }).then((count) => {
        if (count !== categoryIds.length) {
          throw new AppError('NOT_FOUND', 'Sebagian kategori yang dipilih tidak ditemukan');
        }
      }),
    );
  }

  await Promise.all(checks);
}

export async function getCatalog(
  query: BookCatalogQuery,
): Promise<{ items: BookListItemDto[]; meta: PaginatedMeta }> {
  return booksRepo.findCatalogPage(query);
}

export async function getBookDetail(id: string, viewer?: AuthRequestUser): Promise<BookDetailDto> {
  const book = await prisma.book.findUnique({
    where: { id },
    include: {
      rack: {
        select: { id: true, code: true, name: true, location: true },
      },
      categories: {
        select: {
          category: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
      copies: {
        select: {
          id: true,
          status: true,
          qrCode: true,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
    },
  });

  if (!book) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const isStaffOrAdmin = viewer?.role === 'STAFF' || viewer?.role === 'ADMIN';
  const copiesSummary = computeCopiesSummary(book.copies);
  const categoryIds = book.categories.map((entry) => entry.category.id);

  const [recentReviewRows, similarBooks, viewerInfo] = await Promise.all([
    prisma.review.findMany({
      where: { bookId: id, isHidden: false },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
      include: {
        user: { select: { name: true } },
      },
    }),
    booksRepo.findSimilarBooks(id, categoryIds, 6),
    viewer?.role === 'MEMBER'
      ? Promise.all([
          prisma.loan.count({
            where: {
              memberId: viewer.id,
              bookCopy: { bookId: id },
            },
          }),
          prisma.review.findUnique({
            where: {
              bookId_userId: { bookId: id, userId: viewer.id },
            },
            include: {
              user: { select: { name: true } },
            },
          }),
        ])
      : Promise.resolve(null),
  ]);

  const copies: BookDetailCopyDto[] = book.copies.map((copy) => ({
    id: copy.id,
    status: copy.status,
    ...(isStaffOrAdmin ? { qrCode: copy.qrCode } : {}),
  }));

  const detail: BookDetailDto = {
    id: book.id,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl,
    publishYear: book.publishYear,
    averageRating: Number(book.averageRating),
    reviewCount: book.reviewCount,
    totalCopies: copiesSummary.total,
    availableCopies: copiesSummary.available,
    categories: book.categories.map((entry) => ({
      id: entry.category.id,
      name: entry.category.name,
      slug: entry.category.slug,
    })),
    rack: book.rack,
    synopsis: book.synopsis,
    isbn: book.isbn,
    publisher: book.publisher,
    pages: book.pages,
    language: book.language,
    copies,
    copiesSummary,
    recentReviews: recentReviewRows.map(toReviewDto),
    similarBooks,
    ...(viewerInfo !== null
      ? {
          viewer: {
            canReview: viewerInfo[0] > 0,
            myReview: viewerInfo[1] ? toReviewDto(viewerInfo[1]) : null,
          },
        }
      : {}),
  };

  return detail;
}

export async function createBook(
  actor: AuthRequestUser,
  input: CreateBookInput,
  ip: string | null,
): Promise<BookDetailDto> {
  await validateBookReferences(input.rackId, input.categoryIds);

  if (input.isbn) {
    const existingIsbn = await prisma.book.findUnique({
      where: { isbn: input.isbn },
      select: { id: true },
    });
    if (existingIsbn) {
      throw new AppError('ISBN_TAKEN');
    }
  }

  try {
    const createdId = await prisma.$transaction(async (tx) => {
      const created = await tx.book.create({
        data: {
          title: input.title,
          author: input.author,
          publisher: input.publisher ?? null,
          publishYear: input.publishYear ?? null,
          isbn: input.isbn ?? null,
          synopsis: input.synopsis ?? null,
          pages: input.pages ?? null,
          language: input.language,
          rackId: input.rackId ?? null,
        },
        select: { id: true, title: true },
      });

      if (input.categoryIds.length > 0) {
        await tx.bookCategory.createMany({
          data: input.categoryIds.map((categoryId) => ({
            bookId: created.id,
            categoryId,
          })),
          skipDuplicates: true,
        });
      }

      if (input.initialCopies > 0) {
        const qrCodes = await generateUniqueQrCodes(tx, input.initialCopies);
        await tx.bookCopy.createMany({
          data: qrCodes.map((qrCode) => ({
            bookId: created.id,
            qrCode,
            status: 'AVAILABLE',
          })),
        });
      }

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'BOOK_CREATE',
        entityType: 'Book',
        entityId: created.id,
        metadata: {
          title: created.title,
          initialCopies: input.initialCopies,
        },
        ip,
      });

      return created.id;
    });

    return await getBookDetail(createdId, actor);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('ISBN_TAKEN');
    }
    throw err;
  }
}

export async function updateBook(
  actor: AuthRequestUser,
  id: string,
  input: UpdateBookInput,
  ip: string | null,
): Promise<BookDetailDto> {
  const existing = await prisma.book.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      author: true,
      publisher: true,
      publishYear: true,
      isbn: true,
      synopsis: true,
      pages: true,
      language: true,
      rackId: true,
      categories: { select: { categoryId: true } },
    },
  });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  await validateBookReferences(input.rackId, input.categoryIds);

  if (input.isbn && input.isbn !== existing.isbn) {
    const duplicate = await prisma.book.findUnique({
      where: { isbn: input.isbn },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('ISBN_TAKEN');
    }
  }

  const changedFields: string[] = [];
  const scalarFields = [
    'title',
    'author',
    'publisher',
    'publishYear',
    'isbn',
    'synopsis',
    'pages',
    'language',
    'rackId',
  ] as const;

  for (const field of scalarFields) {
    if (input[field] !== undefined && input[field] !== existing[field]) {
      changedFields.push(field);
    }
  }

  if (input.categoryIds !== undefined) {
    const prevCats = existing.categories.map((c) => c.categoryId).sort();
    const nextCats = [...input.categoryIds].sort();
    if (
      prevCats.length !== nextCats.length ||
      prevCats.some((catId, idx) => catId !== nextCats[idx])
    ) {
      changedFields.push('categoryIds');
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.book.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.author !== undefined ? { author: input.author } : {}),
          ...(input.publisher !== undefined ? { publisher: input.publisher } : {}),
          ...(input.publishYear !== undefined ? { publishYear: input.publishYear } : {}),
          ...(input.isbn !== undefined ? { isbn: input.isbn } : {}),
          ...(input.synopsis !== undefined ? { synopsis: input.synopsis } : {}),
          ...(input.pages !== undefined ? { pages: input.pages } : {}),
          ...(input.language !== undefined ? { language: input.language } : {}),
          ...(input.rackId !== undefined ? { rackId: input.rackId } : {}),
        },
      });

      if (input.categoryIds !== undefined) {
        await tx.bookCategory.deleteMany({ where: { bookId: id } });
        if (input.categoryIds.length > 0) {
          await tx.bookCategory.createMany({
            data: input.categoryIds.map((categoryId) => ({
              bookId: id,
              categoryId,
            })),
            skipDuplicates: true,
          });
        }
      }

      if (changedFields.length > 0) {
        await recordAudit(tx, {
          actorId: actor.id,
          action: 'BOOK_UPDATE',
          entityType: 'Book',
          entityId: id,
          metadata: { changedFields },
          ip,
        });
      }
    });

    return await getBookDetail(id, actor);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('ISBN_TAKEN');
    }
    throw err;
  }
}

export async function updateBookCover(
  actor: AuthRequestUser,
  id: string,
  file: Express.Multer.File | undefined,
  ip: string | null,
): Promise<{ coverUrl: string }> {
  if (!file) {
    throw new AppError('BAD_REQUEST', 'File cover buku wajib diunggah');
  }

  const existing = await prisma.book.findUnique({
    where: { id },
    select: { id: true, coverUrl: true },
  });

  if (!existing) {
    await deleteUploadedFile(file.path);
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const nextCoverUrl = `/uploads/covers/${file.filename}`;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.book.update({
        where: { id },
        data: { coverUrl: nextCoverUrl },
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'BOOK_UPDATE',
        entityType: 'Book',
        entityId: id,
        metadata: { changedFields: ['coverUrl'] },
        ip,
      });
    });
  } catch (err) {
    await deleteUploadedFile(file.path);
    throw err;
  }

  if (existing.coverUrl && existing.coverUrl !== nextCoverUrl) {
    await deleteCoverFile(existing.coverUrl);
  }

  return { coverUrl: nextCoverUrl };
}

export async function deleteBookCover(
  actor: AuthRequestUser,
  id: string,
  ip: string | null,
): Promise<void> {
  const existing = await prisma.book.findUnique({
    where: { id },
    select: { id: true, coverUrl: true },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  await prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id },
      data: { coverUrl: null },
    });

    await recordAudit(tx, {
      actorId: actor.id,
      action: 'BOOK_UPDATE',
      entityType: 'Book',
      entityId: id,
      metadata: { changedFields: ['coverUrl'], removedCover: true },
      ip,
    });
  });

  await deleteCoverFile(existing.coverUrl);
}

export async function deleteBook(
  actor: AuthRequestUser,
  id: string,
  ip: string | null,
): Promise<void> {
  const existing = await prisma.book.findUnique({
    where: { id },
    select: { id: true, title: true, coverUrl: true },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const [activeLoans, totalLoans] = await Promise.all([
    prisma.loan.count({
      where: {
        bookCopy: { bookId: id },
        status: 'BORROWED',
      },
    }),
    prisma.loan.count({
      where: {
        bookCopy: { bookId: id },
      },
    }),
  ]);

  if (activeLoans > 0) {
    throw new AppError('BOOK_HAS_ACTIVE_LOANS');
  }
  if (totalLoans > 0) {
    throw new AppError('BOOK_HAS_LOAN_HISTORY');
  }

  await prisma.$transaction(async (tx) => {
    await tx.book.delete({ where: { id } });

    await recordAudit(tx, {
      actorId: actor.id,
      action: 'BOOK_DELETE',
      entityType: 'Book',
      entityId: id,
      metadata: { title: existing.title },
      ip,
    });
  });

  await deleteCoverFile(existing.coverUrl);
}
