import {
  buildPaginationMeta,
  toSkipTake,
  type ListAdminReviewsQuery,
  type ListReviewsQuery,
  type ModerateReviewInput,
  type PaginatedMeta,
  type ReviewDto,
  type UpsertReviewInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import type { Tx } from '../../lib/db-types.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { recordAudit } from '../audit-logs/audit.service.js';

const reviewWithUserInclude = {
  user: { select: { name: true } },
} satisfies Prisma.ReviewInclude;

const reviewAdminInclude = {
  user: { select: { name: true } },
  book: { select: { title: true } },
} satisfies Prisma.ReviewInclude;

type ReviewWithUser = Prisma.ReviewGetPayload<{
  include: typeof reviewWithUserInclude;
}>;

type ReviewWithBookAndUser = Prisma.ReviewGetPayload<{
  include: typeof reviewAdminInclude;
}>;

function mapReview(row: ReviewWithUser, bookTitle?: string): ReviewDto {
  return {
    id: row.id,
    bookId: row.bookId,
    ...(bookTitle !== undefined ? { bookTitle } : {}),
    userId: row.userId,
    userName: row.user.name,
    rating: row.rating,
    comment: row.comment,
    isHidden: row.isHidden,
    hiddenReason: row.hiddenReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAdminReview(row: ReviewWithBookAndUser): ReviewDto {
  return mapReview(row, row.book.title);
}

export async function recalculateBookRating(tx: Tx, bookId: string): Promise<void> {
  const agg = await tx.review.aggregate({
    where: { bookId, isHidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });

  const avg = agg._avg.rating ?? 0;
  const roundedAvg = Math.round(avg * 100) / 100;

  await tx.book.update({
    where: { id: bookId },
    data: {
      averageRating: roundedAvg,
      reviewCount: agg._count._all,
    },
  });
}

export async function listBookReviews(
  bookId: string,
  query: ListReviewsQuery,
  viewer?: AuthRequestUser,
): Promise<{ items: ReviewDto[]; meta: PaginatedMeta }> {
  const bookExists = await prisma.book.count({ where: { id: bookId } });
  if (bookExists === 0) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const isStaffOrAdmin = viewer?.role === 'STAFF' || viewer?.role === 'ADMIN';
  const showHidden = isStaffOrAdmin && query.includeHidden === true;

  const where: Prisma.ReviewWhereInput = {
    bookId,
    ...(showHidden ? {} : { isHidden: false }),
  };

  const { skip, take } = toSkipTake(query.page, query.limit);

  const [total, rows] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: reviewWithUserInclude,
    }),
  ]);

  return {
    items: rows.map((row) => mapReview(row)),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function listAdminReviews(
  query: ListAdminReviewsQuery,
): Promise<{ items: ReviewDto[]; meta: PaginatedMeta }> {
  const { skip, take } = toSkipTake(query.page, query.limit);
  const search = query.search?.trim();

  const where: Prisma.ReviewWhereInput = {
    ...(query.isHidden !== undefined ? { isHidden: query.isHidden } : {}),
    ...(query.rating !== undefined ? { rating: query.rating } : {}),
    ...(search
      ? {
          OR: [
            { comment: { contains: search, mode: 'insensitive' } },
            { book: { title: { contains: search, mode: 'insensitive' } } },
            { user: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: reviewAdminInclude,
    }),
  ]);

  return {
    items: rows.map(mapAdminReview),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function upsertBookReview(
  actor: AuthRequestUser,
  bookId: string,
  input: UpsertReviewInput,
): Promise<{ review: ReviewDto; created: boolean }> {
  return prisma.$transaction(async (tx) => {
    const [bookExists, loanCount, existing] = await Promise.all([
      tx.book.count({ where: { id: bookId } }),
      tx.loan.count({
        where: {
          memberId: actor.id,
          bookCopy: { bookId },
        },
      }),
      tx.review.findUnique({
        where: { bookId_userId: { bookId, userId: actor.id } },
        select: { id: true },
      }),
    ]);

    if (bookExists === 0) {
      throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
    }

    if (loanCount === 0) {
      throw new AppError('REVIEW_NOT_ELIGIBLE');
    }

    const commentValue = input.comment !== undefined ? input.comment : null;

    // Saat update: jangan mereset isHidden/hiddenReason/moderatedById yang sudah dimoderasi
    const saved = await tx.review.upsert({
      where: {
        bookId_userId: { bookId, userId: actor.id },
      },
      create: {
        bookId,
        userId: actor.id,
        rating: input.rating,
        comment: commentValue,
      },
      update: {
        rating: input.rating,
        ...(input.comment !== undefined ? { comment: input.comment } : {}),
      },
      include: reviewWithUserInclude,
    });

    await recalculateBookRating(tx, bookId);

    return {
      review: mapReview(saved),
      created: existing === null,
    };
  });
}

export async function moderateReview(
  actor: AuthRequestUser,
  reviewId: string,
  input: ModerateReviewInput,
  ip: string | null,
): Promise<ReviewDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id: reviewId },
      select: { id: true, bookId: true, isHidden: true },
    });

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Ulasan tidak ditemukan');
    }

    const hiddenReason = input.isHidden ? (input.reason ?? null) : null;

    const updated = await tx.review.update({
      where: { id: reviewId },
      data: {
        isHidden: input.isHidden,
        hiddenReason,
        moderatedById: actor.id,
      },
      include: reviewAdminInclude,
    });

    await recalculateBookRating(tx, existing.bookId);

    await recordAudit(tx, {
      actorId: actor.id,
      action: 'REVIEW_MODERATE',
      entityType: 'Review',
      entityId: reviewId,
      metadata: {
        bookId: existing.bookId,
        previousHidden: existing.isHidden,
        isHidden: input.isHidden,
        reason: hiddenReason,
      },
      ip,
    });

    return mapAdminReview(updated);
  });
}

export async function deleteReview(
  actor: AuthRequestUser,
  reviewId: string,
  ip: string | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({
      where: { id: reviewId },
      select: { id: true, bookId: true, userId: true },
    });

    if (!existing || (actor.role === 'MEMBER' && existing.userId !== actor.id)) {
      throw new AppError('NOT_FOUND', 'Ulasan tidak ditemukan');
    }

    await tx.review.delete({ where: { id: reviewId } });
    await recalculateBookRating(tx, existing.bookId);

    if (actor.role !== 'MEMBER') {
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'REVIEW_DELETE',
        entityType: 'Review',
        entityId: reviewId,
        metadata: {
          bookId: existing.bookId,
          reviewAuthorId: existing.userId,
        },
        ip,
      });
    }
  });
}
