import {
  buildPaginationMeta,
  toSkipTake,
  type BookCatalogQuery,
  type BookListItemDto,
  type PaginatedMeta,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { bookListSelect, toBookListItem } from './books.mapper.js';

const NON_POPULAR_SORT_MAP: Readonly<
  Record<'newest' | 'title' | 'rating', Prisma.BookOrderByWithRelationInput>
> = {
  newest: { createdAt: 'desc' },
  title: { title: 'asc' },
  rating: { averageRating: 'desc' },
};

export function buildCatalogWhere(query: BookCatalogQuery): Prisma.BookWhereInput {
  const search = query.search?.trim();

  const publishYearFilter: Prisma.IntNullableFilter = {
    ...(query.yearFrom !== undefined ? { gte: query.yearFrom } : {}),
    ...(query.yearTo !== undefined ? { lte: query.yearTo } : {}),
  };

  return {
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { author: { contains: search, mode: 'insensitive' } },
            { isbn: { contains: search, mode: 'insensitive' } },
            { publisher: { contains: search, mode: 'insensitive' } },
            { synopsis: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(query.categoryIds && query.categoryIds.length > 0
      ? {
          categories: {
            some: {
              categoryId: { in: query.categoryIds },
            },
          },
        }
      : {}),
    ...(query.rackId ? { rackId: query.rackId } : {}),
    ...(query.yearFrom !== undefined || query.yearTo !== undefined
      ? { publishYear: publishYearFilter }
      : {}),
    ...(query.availability === 'available'
      ? {
          copies: {
            some: {
              status: 'AVAILABLE',
            },
          },
        }
      : {}),
  };
}

export async function countAvailableByBookIds(bookIds: string[]): Promise<Map<string, number>> {
  if (bookIds.length === 0) {
    return new Map();
  }

  const grouped = await prisma.bookCopy.groupBy({
    by: ['bookId'],
    where: {
      bookId: { in: bookIds },
      status: 'AVAILABLE',
    },
    _count: {
      _all: true,
    },
  });

  const map = new Map<string, number>();
  for (const row of grouped) {
    map.set(row.bookId, row._count._all);
  }
  return map;
}

async function findPopularBookIds(
  query: BookCatalogQuery,
  skip: number,
  take: number,
): Promise<{ total: number; ids: string[] }> {
  const conditions: Prisma.Sql[] = [];
  const search = query.search?.trim();

  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      Prisma.sql`(
        b."title" ILIKE ${pattern}
        OR b."author" ILIKE ${pattern}
        OR COALESCE(b."isbn", '') ILIKE ${pattern}
        OR COALESCE(b."publisher", '') ILIKE ${pattern}
        OR COALESCE(b."synopsis", '') ILIKE ${pattern}
      )`,
    );
  }

  if (query.categoryIds && query.categoryIds.length > 0) {
    const uuidParams = query.categoryIds.map((id) => Prisma.sql`${id}::uuid`);
    conditions.push(
      Prisma.sql`EXISTS (
        SELECT 1
        FROM "book_categories" bc_f
        WHERE bc_f."bookId" = b."id"
          AND bc_f."categoryId" IN (${Prisma.join(uuidParams)})
      )`,
    );
  }

  if (query.rackId) {
    conditions.push(Prisma.sql`b."rackId" = ${query.rackId}::uuid`);
  }

  if (query.yearFrom !== undefined) {
    conditions.push(Prisma.sql`b."publishYear" >= ${query.yearFrom}`);
  }

  if (query.yearTo !== undefined) {
    conditions.push(Prisma.sql`b."publishYear" <= ${query.yearTo}`);
  }

  if (query.availability === 'available') {
    conditions.push(
      Prisma.sql`EXISTS (
        SELECT 1
        FROM "book_copies" cp_a
        WHERE cp_a."bookId" = b."id"
          AND cp_a."status" = 'AVAILABLE'
      )`,
    );
  }

  const whereClause =
    conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

  const [countRows, idRows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::int AS "total"
      FROM "books" b
      ${whereClause}
    `,
    prisma.$queryRaw<Array<{ id: string }>>`
      SELECT b."id"
      FROM "books" b
      LEFT JOIN "book_copies" cp ON cp."bookId" = b."id"
      LEFT JOIN "loans" l ON l."bookCopyId" = cp."id"
      ${whereClause}
      GROUP BY b."id"
      ORDER BY COUNT(l."id") DESC, b."id" ASC
      LIMIT ${take}
      OFFSET ${skip}
    `,
  ]);

  return {
    total: countRows[0]?.total ?? 0,
    ids: idRows.map((row) => row.id),
  };
}

export async function findCatalogPage(
  query: BookCatalogQuery,
): Promise<{ items: BookListItemDto[]; meta: PaginatedMeta }> {
  const { skip, take } = toSkipTake(query.page, query.limit);

  if (query.sort === 'popular') {
    const { total, ids } = await findPopularBookIds(query, skip, take);
    if (ids.length === 0) {
      return {
        items: [],
        meta: buildPaginationMeta(query.page, query.limit, total),
      };
    }

    const [rows, availableMap] = await Promise.all([
      prisma.book.findMany({
        where: { id: { in: ids } },
        select: bookListSelect,
      }),
      countAvailableByBookIds(ids),
    ]);

    const rowById = new Map(rows.map((row) => [row.id, row]));
    const items: BookListItemDto[] = [];
    for (const id of ids) {
      const row = rowById.get(id);
      if (row) {
        items.push(toBookListItem(row, availableMap.get(id) ?? 0));
      }
    }

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  const where = buildCatalogWhere(query);
  const sortOrder = NON_POPULAR_SORT_MAP[query.sort];

  const [total, rows] = await Promise.all([
    prisma.book.count({ where }),
    prisma.book.findMany({
      where,
      select: bookListSelect,
      orderBy: [sortOrder, { id: 'asc' }],
      skip,
      take,
    }),
  ]);

  const ids = rows.map((row) => row.id);
  const availableMap = await countAvailableByBookIds(ids);
  const items = rows.map((row) => toBookListItem(row, availableMap.get(row.id) ?? 0));

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function findSimilarBooks(
  bookId: string,
  categoryIds: string[],
  limit = 6,
): Promise<BookListItemDto[]> {
  if (categoryIds.length === 0) {
    return [];
  }

  const rows = await prisma.book.findMany({
    where: {
      id: { not: bookId },
      categories: {
        some: {
          categoryId: { in: categoryIds },
        },
      },
    },
    select: bookListSelect,
    orderBy: [{ averageRating: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    take: limit,
  });

  const availableMap = await countAvailableByBookIds(rows.map((r) => r.id));
  return rows.map((row) => toBookListItem(row, availableMap.get(row.id) ?? 0));
}
