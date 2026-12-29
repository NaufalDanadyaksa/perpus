import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';

export interface PersonalizedScoreRow {
  bookId: string;
  score: number;
  contentScore: number;
  collabScore: number;
  popularityScore: number;
  topCategoryName: string | null;
  topCategoryPref: number;
  authorPref: number;
  topAuthor: string;
}

export interface PopularFallbackRow {
  bookId: string;
  score: number;
}

export async function findUserBorrowedBookIds(userId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ bookId: string }>>`
    SELECT DISTINCT bc."bookId"
    FROM "loans" l
    JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
    WHERE l."memberId" = ${userId}::uuid
  `;
  return rows.map((row) => row.bookId);
}

export async function findPersonalized(
  userId: string,
  limit: number,
): Promise<PersonalizedScoreRow[]> {
  return prisma.$queryRaw<PersonalizedScoreRow[]>`
    WITH user_books AS (
      SELECT
        bc."bookId",
        MAX(CASE WHEN r."rating" >= 4 THEN 1.5::float8 ELSE 1.0::float8 END) AS weight
      FROM "loans" l
      JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
      LEFT JOIN "reviews" r ON r."bookId" = bc."bookId" AND r."userId" = l."memberId"
      WHERE l."memberId" = ${userId}::uuid
      GROUP BY bc."bookId"
    ),
    cat_raw AS (
      SELECT
        bcat."categoryId",
        c."name" AS "categoryName",
        SUM(ub.weight)::float8 AS raw_weight
      FROM user_books ub
      JOIN "book_categories" bcat ON bcat."bookId" = ub."bookId"
      JOIN "categories" c ON c."id" = bcat."categoryId"
      GROUP BY bcat."categoryId", c."name"
    ),
    cat_pref AS (
      SELECT
        "categoryId",
        "categoryName",
        (raw_weight / NULLIF(MAX(raw_weight) OVER (), 0))::float8 AS pref
      FROM cat_raw
    ),
    author_raw AS (
      SELECT
        b."author",
        SUM(ub.weight)::float8 AS raw_weight
      FROM user_books ub
      JOIN "books" b ON b."id" = ub."bookId"
      GROUP BY b."author"
    ),
    author_pref AS (
      SELECT
        "author",
        (raw_weight / NULLIF(MAX(raw_weight) OVER (), 0))::float8 AS pref
      FROM author_raw
    ),
    similar_users AS (
      SELECT DISTINCT l."memberId"
      FROM "loans" l
      JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
      JOIN user_books ub ON ub."bookId" = bc."bookId"
      WHERE l."memberId" <> ${userId}::uuid
    ),
    collab_raw AS (
      SELECT
        bc."bookId",
        COUNT(DISTINCT l."memberId")::float8 AS raw_collab
      FROM "loans" l
      JOIN similar_users su ON su."memberId" = l."memberId"
      JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
      WHERE bc."bookId" NOT IN (SELECT "bookId" FROM user_books)
      GROUP BY bc."bookId"
    ),
    collab_norm AS (
      SELECT
        "bookId",
        (raw_collab / NULLIF(MAX(raw_collab) OVER (), 0))::float8 AS collab_score
      FROM collab_raw
    ),
    loans_90d_raw AS (
      SELECT
        bc."bookId",
        COUNT(l."id")::float8 AS loan_cnt
      FROM "loans" l
      JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
      WHERE l."borrowedAt" >= NOW() - INTERVAL '90 days'
      GROUP BY bc."bookId"
    ),
    loans_90d_norm AS (
      SELECT
        "bookId",
        (loan_cnt / NULLIF(MAX(loan_cnt) OVER (), 0))::float8 AS norm_loans
      FROM loans_90d_raw
    ),
    copy_stats AS (
      SELECT
        "bookId",
        COUNT(*)::int AS total_copies,
        COUNT(*) FILTER (WHERE "status" = 'AVAILABLE')::int AS available_copies
      FROM "book_copies"
      GROUP BY "bookId"
    ),
    book_top_cat AS (
      SELECT DISTINCT ON (bcat."bookId")
        bcat."bookId",
        cp."categoryName" AS top_category_name,
        cp.pref AS top_category_pref
      FROM "book_categories" bcat
      JOIN cat_pref cp ON cp."categoryId" = bcat."categoryId"
      ORDER BY bcat."bookId", cp.pref DESC, cp."categoryName" ASC
    ),
    scored AS (
      SELECT
        b."id" AS "bookId",
        (0.7 * COALESCE(btc.top_category_pref, 0.0) + 0.3 * COALESCE(ap.pref, 0.0))::float8 AS "contentScore",
        COALESCE(cn.collab_score, 0.0)::float8 AS "collabScore",
        (0.5 * (b."averageRating"::float8 / 5.0) + 0.5 * COALESCE(l90.norm_loans, 0.0))::float8 AS "popularityScore",
        (CASE WHEN cs.available_copies > 0 THEN 0.05 ELSE 0.0 END)::float8 AS "availBonus",
        btc.top_category_name AS "topCategoryName",
        COALESCE(btc.top_category_pref, 0.0)::float8 AS "topCategoryPref",
        COALESCE(ap.pref, 0.0)::float8 AS "authorPref",
        b."author" AS "topAuthor"
      FROM "books" b
      JOIN copy_stats cs ON cs."bookId" = b."id" AND cs.total_copies > 0
      LEFT JOIN book_top_cat btc ON btc."bookId" = b."id"
      LEFT JOIN author_pref ap ON ap."author" = b."author"
      LEFT JOIN collab_norm cn ON cn."bookId" = b."id"
      LEFT JOIN loans_90d_norm l90 ON l90."bookId" = b."id"
      WHERE b."id" NOT IN (SELECT "bookId" FROM user_books)
    )
    SELECT
      "bookId",
      (0.50 * "contentScore" + 0.35 * "collabScore" + 0.15 * "popularityScore" + "availBonus")::float8 AS "score",
      "contentScore",
      "collabScore",
      "popularityScore",
      "topCategoryName",
      "topCategoryPref",
      "authorPref",
      "topAuthor"
    FROM scored
    ORDER BY "score" DESC, "bookId" ASC
    LIMIT ${limit}
  `;
}

export async function findPopularFallback(
  excludeIds: string[],
  limit: number,
): Promise<PopularFallbackRow[]> {
  const excludeClause =
    excludeIds.length > 0
      ? Prisma.sql`AND b."id" NOT IN (${Prisma.join(excludeIds.map((id) => Prisma.sql`${id}::uuid`))})`
      : Prisma.empty;

  return prisma.$queryRaw<PopularFallbackRow[]>`
    WITH loans_30d_raw AS (
      SELECT
        bc."bookId",
        COUNT(l."id")::float8 AS loan_cnt
      FROM "loans" l
      JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
      WHERE l."borrowedAt" >= NOW() - INTERVAL '30 days'
      GROUP BY bc."bookId"
    ),
    loans_30d_norm AS (
      SELECT
        "bookId",
        (loan_cnt / NULLIF(MAX(loan_cnt) OVER (), 0))::float8 AS norm_loans
      FROM loans_30d_raw
    ),
    available_books AS (
      SELECT "bookId"
      FROM "book_copies"
      WHERE "status" = 'AVAILABLE'
      GROUP BY "bookId"
    )
    SELECT
      b."id" AS "bookId",
      (0.6 * COALESCE(l30.norm_loans, 0.0) + 0.4 * (b."averageRating"::float8 / 5.0))::float8 AS "score"
    FROM "books" b
    JOIN available_books ab ON ab."bookId" = b."id"
    LEFT JOIN loans_30d_norm l30 ON l30."bookId" = b."id"
    WHERE 1 = 1
    ${excludeClause}
    ORDER BY "score" DESC, b."reviewCount" DESC, b."createdAt" DESC, b."id" ASC
    LIMIT ${limit}
  `;
}
