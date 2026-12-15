import type { BookCopiesSummaryDto, BookListItemDto, CopyStatus, ReviewDto } from '@perpus/shared';
import type { Prisma } from '../../generated/prisma/client.js';

export const bookListSelect = {
  id: true,
  title: true,
  author: true,
  coverUrl: true,
  publishYear: true,
  averageRating: true,
  reviewCount: true,
  _count: {
    select: {
      copies: true,
    },
  },
  categories: {
    select: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
  rack: {
    select: {
      id: true,
      code: true,
      name: true,
      location: true,
    },
  },
} satisfies Prisma.BookSelect;

export type BookListRow = Prisma.BookGetPayload<{
  select: typeof bookListSelect;
}>;

export function toBookListItem(row: BookListRow, availableCopies: number): BookListItemDto {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    coverUrl: row.coverUrl,
    publishYear: row.publishYear,
    averageRating: Number(row.averageRating),
    reviewCount: row.reviewCount,
    totalCopies: row._count.copies,
    availableCopies,
    categories: row.categories.map((entry) => ({
      id: entry.category.id,
      name: entry.category.name,
      slug: entry.category.slug,
    })),
    rack: row.rack
      ? {
          id: row.rack.id,
          code: row.rack.code,
          name: row.rack.name,
          location: row.rack.location,
        }
      : null,
  };
}

export function computeCopiesSummary(
  copies: ReadonlyArray<{ status: CopyStatus }>,
): BookCopiesSummaryDto {
  const summary: BookCopiesSummaryDto = {
    total: copies.length,
    available: 0,
    borrowed: 0,
    damaged: 0,
    lost: 0,
  };

  for (const copy of copies) {
    switch (copy.status) {
      case 'AVAILABLE':
        summary.available += 1;
        break;
      case 'BORROWED':
        summary.borrowed += 1;
        break;
      case 'DAMAGED':
        summary.damaged += 1;
        break;
      case 'LOST':
        summary.lost += 1;
        break;
    }
  }

  return summary;
}

export interface ReviewWithUserRow {
  id: string;
  bookId: string;
  userId: string;
  rating: number;
  comment: string | null;
  isHidden: boolean;
  hiddenReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  user: {
    name: string;
  };
}

export function toReviewDto(row: ReviewWithUserRow): ReviewDto {
  return {
    id: row.id,
    bookId: row.bookId,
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
