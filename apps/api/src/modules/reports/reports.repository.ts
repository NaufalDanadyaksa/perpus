import {
  addCalendarDays,
  calculateLateFine,
  countOverdueOperationalDays,
  dateStringToUtcDate,
  endOfMonthLocal,
  startOfMonthLocal,
  utcDateToDateString,
  type CopyStatus,
  type DashboardDto,
  type DashboardOverdueLoanDto,
  type DashboardQuery,
  type DashboardTopBookDto,
  type DashboardTrendPointDto,
  type DateString,
  type OperatingCalendar,
} from '@perpus/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';

export interface DashboardKpiRaw {
  totalBooks: number;
  totalCopies: number;
  availableCopies: number;
  borrowedCopies: number;
  damagedCopies: number;
  lostCopies: number;
  activeLoans: number;
  overdueLoans: number;
  activeMembers: number;
  unpaidFinesTotal: number;
  monthlyFineRevenue: number;
}

export async function getKpis(today: DateString): Promise<DashboardKpiRaw> {
  const todayUtc = dateStringToUtcDate(today);
  const monthStart = new Date(`${startOfMonthLocal(today)}T00:00:00.000+07:00`);
  const monthEnd = new Date(`${endOfMonthLocal(today)}T23:59:59.999+07:00`);

  const [
    totalBooks,
    copyGroups,
    activeLoans,
    overdueLoans,
    activeMembers,
    paidMonthAgg,
    unpaidAgg,
  ] = await Promise.all([
    prisma.book.count(),
    prisma.bookCopy.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.loan.count({ where: { status: 'BORROWED' } }),
    prisma.loan.count({ where: { status: 'BORROWED', dueDate: { lt: todayUtc } } }),
    prisma.user.count({ where: { role: 'MEMBER', status: 'ACTIVE' } }),
    prisma.fine.aggregate({
      where: {
        status: 'PAID',
        paidAt: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    }),
    prisma.fine.aggregate({
      where: { status: 'UNPAID' },
      _sum: { amount: true },
    }),
  ]);

  const copyCounts: Record<CopyStatus, number> = {
    AVAILABLE: 0,
    BORROWED: 0,
    DAMAGED: 0,
    LOST: 0,
  };
  let totalCopies = 0;
  for (const row of copyGroups) {
    copyCounts[row.status] = row._count._all;
    totalCopies += row._count._all;
  }

  return {
    totalBooks,
    totalCopies,
    availableCopies: copyCounts.AVAILABLE,
    borrowedCopies: copyCounts.BORROWED,
    damagedCopies: copyCounts.DAMAGED,
    lostCopies: copyCounts.LOST,
    activeLoans,
    overdueLoans,
    activeMembers,
    unpaidFinesTotal: unpaidAgg._sum.amount ?? 0,
    monthlyFineRevenue: paidMonthAgg._sum.amount ?? 0,
  };
}

export async function getTrend(
  range: DashboardQuery['range'],
  today: DateString,
): Promise<DashboardTrendPointDto[]> {
  const tz = env.APP_TIMEZONE;

  if (range === '12m') {
    const endMonthStart = startOfMonthLocal(today);
    return prisma.$queryRaw<DashboardTrendPointDto[]>`
      WITH series AS (
        SELECT gs::date AS bucket
        FROM generate_series(
          (${endMonthStart}::date - INTERVAL '11 months')::date,
          ${endMonthStart}::date,
          INTERVAL '1 month'
        ) AS gs
      ),
      borrowed_agg AS (
        SELECT date_trunc('month', "borrowedAt" AT TIME ZONE ${tz})::date AS bucket, COUNT(*)::int AS cnt
        FROM "loans"
        WHERE date_trunc('month', "borrowedAt" AT TIME ZONE ${tz})::date
          BETWEEN (${endMonthStart}::date - INTERVAL '11 months')::date AND ${endMonthStart}::date
        GROUP BY 1
      ),
      returned_agg AS (
        SELECT date_trunc('month', "returnedAt" AT TIME ZONE ${tz})::date AS bucket, COUNT(*)::int AS cnt
        FROM "loans"
        WHERE "returnedAt" IS NOT NULL
          AND date_trunc('month', "returnedAt" AT TIME ZONE ${tz})::date
            BETWEEN (${endMonthStart}::date - INTERVAL '11 months')::date AND ${endMonthStart}::date
        GROUP BY 1
      )
      SELECT
        to_char(s.bucket, 'YYYY-MM') AS "label",
        COALESCE(b.cnt, 0)::int AS "borrowed",
        COALESCE(r.cnt, 0)::int AS "returned"
      FROM series s
      LEFT JOIN borrowed_agg b ON b.bucket = s.bucket
      LEFT JOIN returned_agg r ON r.bucket = s.bucket
      ORDER BY s.bucket ASC
    `;
  }

  const daysBack = range === '7d' ? 6 : 29;
  const startDate = addCalendarDays(today, -daysBack);

  return prisma.$queryRaw<DashboardTrendPointDto[]>`
    WITH series AS (
      SELECT gs::date AS bucket
      FROM generate_series(${startDate}::date, ${today}::date, INTERVAL '1 day') AS gs
    ),
    borrowed_agg AS (
      SELECT ("borrowedAt" AT TIME ZONE ${tz})::date AS bucket, COUNT(*)::int AS cnt
      FROM "loans"
      WHERE ("borrowedAt" AT TIME ZONE ${tz})::date BETWEEN ${startDate}::date AND ${today}::date
      GROUP BY 1
    ),
    returned_agg AS (
      SELECT ("returnedAt" AT TIME ZONE ${tz})::date AS bucket, COUNT(*)::int AS cnt
      FROM "loans"
      WHERE "returnedAt" IS NOT NULL
        AND ("returnedAt" AT TIME ZONE ${tz})::date BETWEEN ${startDate}::date AND ${today}::date
      GROUP BY 1
    )
    SELECT
      to_char(s.bucket, 'YYYY-MM-DD') AS "label",
      COALESCE(b.cnt, 0)::int AS "borrowed",
      COALESCE(r.cnt, 0)::int AS "returned"
    FROM series s
    LEFT JOIN borrowed_agg b ON b.bucket = s.bucket
    LEFT JOIN returned_agg r ON r.bucket = s.bucket
    ORDER BY s.bucket ASC
  `;
}

export async function getTopBooks(
  currentNow: Date,
  limit = 10,
  days = 90,
): Promise<DashboardTopBookDto[]> {
  const since = new Date(currentNow.getTime() - days * 86_400_000);

  return prisma.$queryRaw<DashboardTopBookDto[]>`
    SELECT
      b."id" AS "bookId",
      b."title",
      b."author",
      b."coverUrl",
      COUNT(l."id")::int AS "borrowCount"
    FROM "loans" l
    JOIN "book_copies" bc ON bc."id" = l."bookCopyId"
    JOIN "books" b ON b."id" = bc."bookId"
    WHERE l."borrowedAt" >= ${since}
    GROUP BY b."id", b."title", b."author", b."coverUrl"
    ORDER BY "borrowCount" DESC, b."id" ASC
    LIMIT ${limit}
  `;
}

export async function getOverdueList(
  today: DateString,
  calendar: OperatingCalendar,
  lateFinePerDay: number,
  limit = 20,
): Promise<DashboardOverdueLoanDto[]> {
  const todayUtc = dateStringToUtcDate(today);

  const rows = await prisma.loan.findMany({
    where: {
      status: 'BORROWED',
      dueDate: { lt: todayUtc },
    },
    orderBy: [{ dueDate: 'asc' }, { borrowedAt: 'asc' }],
    take: limit,
    select: {
      id: true,
      loanCode: true,
      dueDate: true,
      member: {
        select: {
          name: true,
          email: true,
          phone: true,
        },
      },
      bookCopy: {
        select: {
          qrCode: true,
          book: {
            select: { title: true },
          },
        },
      },
    },
  });

  return rows.map((row) => {
    const dueDate = utcDateToDateString(row.dueDate);
    const overdueDays = countOverdueOperationalDays(dueDate, today, calendar);
    return {
      loanId: row.id,
      loanCode: row.loanCode,
      bookTitle: row.bookCopy.book.title,
      copyQrCode: row.bookCopy.qrCode,
      memberName: row.member.name,
      memberEmail: row.member.email,
      memberPhone: row.member.phone,
      dueDate,
      overdueDays,
      estimatedFine: calculateLateFine(overdueDays, lateFinePerDay),
    };
  });
}

export function buildDashboardKpi(
  raw: DashboardKpiRaw,
  includeRevenue: boolean,
): DashboardDto['kpi'] {
  const { monthlyFineRevenue, ...base } = raw;
  return includeRevenue ? { ...base, monthlyFineRevenue } : base;
}
