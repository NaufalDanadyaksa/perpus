import type { RecommendationDto } from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { bookListSelect, toBookListItem } from '../books/books.mapper.js';
import { countAvailableByBookIds } from '../books/books.repository.js';
import * as recRepo from './recommendations.repository.js';

const FALLBACK_REASON = 'Buku terpopuler & rating tertinggi';

interface ScoredEntry {
  bookId: string;
  score: number;
  reason: string;
}

const SIGNAL_WEIGHTS = {
  content: 0.5,
  collab: 0.35,
  popularity: 0.15,
} as const;

export function pickReason(row: recRepo.PersonalizedScoreRow): string {
  const contributions = [
    { key: 'content' as const, value: SIGNAL_WEIGHTS.content * row.contentScore },
    { key: 'collab' as const, value: SIGNAL_WEIGHTS.collab * row.collabScore },
    { key: 'popularity' as const, value: SIGNAL_WEIGHTS.popularity * row.popularityScore },
  ];

  contributions.sort((a, b) => b.value - a.value);
  const dominant = contributions[0];

  if (!dominant || dominant.value <= 0) {
    return FALLBACK_REASON;
  }

  if (dominant.key === 'content') {
    const catContribution = 0.7 * row.topCategoryPref;
    const authorContribution = 0.3 * row.authorPref;
    if (row.topCategoryName && catContribution >= authorContribution) {
      return `Karena kamu sering meminjam kategori ${row.topCategoryName}`;
    }
    return `Karena kamu menyukai karya ${row.topAuthor}`;
  }

  if (dominant.key === 'collab') {
    return 'Sering dipinjam pembaca dengan minat serupa';
  }

  return FALLBACK_REASON;
}

export async function getRecommendations(
  viewer: AuthRequestUser | undefined,
  limit: number,
): Promise<RecommendationDto[]> {
  const entries: ScoredEntry[] = [];
  const seenIds = new Set<string>();

  let hasBorrowHistory = false;

  if (viewer?.role === 'MEMBER') {
    const borrowedBookIds = await recRepo.findUserBorrowedBookIds(viewer.id);

    if (borrowedBookIds.length > 0) {
      hasBorrowHistory = true;
      const personalized = await recRepo.findPersonalized(viewer.id, limit);
      for (const row of personalized) {
        if (!seenIds.has(row.bookId)) {
          seenIds.add(row.bookId);
          entries.push({
            bookId: row.bookId,
            score: Math.round(row.score * 10_000) / 10_000,
            reason: pickReason(row),
          });
        }
      }

      // Bila hasil personal kurang dari limit, lengkapi dengan fallback (kecualikan yang sudah dipinjam)
      if (entries.length < limit) {
        const excludeIds = Array.from(new Set([...borrowedBookIds, ...seenIds]));
        const fallback = await recRepo.findPopularFallback(excludeIds, limit - entries.length);
        for (const row of fallback) {
          if (!seenIds.has(row.bookId)) {
            seenIds.add(row.bookId);
            entries.push({
              bookId: row.bookId,
              score: Math.round(row.score * 10_000) / 10_000,
              reason: FALLBACK_REASON,
            });
          }
        }
      }
    }
  }

  if (!hasBorrowHistory && entries.length === 0) {
    const fallback = await recRepo.findPopularFallback([], limit);
    for (const row of fallback) {
      if (!seenIds.has(row.bookId)) {
        seenIds.add(row.bookId);
        entries.push({
          bookId: row.bookId,
          score: Math.round(row.score * 10_000) / 10_000,
          reason: FALLBACK_REASON,
        });
      }
    }
  }

  if (entries.length === 0) {
    return [];
  }

  const orderedIds = entries.map((e) => e.bookId);
  const [books, availableMap] = await Promise.all([
    prisma.book.findMany({
      where: { id: { in: orderedIds } },
      select: bookListSelect,
    }),
    countAvailableByBookIds(orderedIds),
  ]);

  const bookById = new Map(books.map((b) => [b.id, b]));
  const result: RecommendationDto[] = [];

  for (const entry of entries) {
    const bookRow = bookById.get(entry.bookId);
    if (bookRow) {
      result.push({
        book: toBookListItem(bookRow, availableMap.get(bookRow.id) ?? 0),
        score: entry.score,
        reason: entry.reason,
      });
    }
  }

  return result;
}
