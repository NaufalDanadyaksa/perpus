import {
  CHAT_LIMITS,
  DAY_OF_WEEK_LABEL,
  FINE_STATUS_LABEL,
  FINE_TYPE_LABEL,
  addCalendarDays,
  buildOperatingCalendar,
  calculateLateFine,
  compareDateStrings,
  countOverdueOperationalDays,
  dateStringToUtcDate,
  formatRupiah,
  getDayOfWeek,
  getOperatingStatus,
  isOperationalDay,
  toLocalDateString,
  utcDateToDateString,
  type DateString,
  type DayOfWeek,
  type FineStatus,
  type FineType,
} from '@perpus/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { now, todayLocal } from '../../lib/clock.js';
import { countAvailableByBookIds } from '../books/books.repository.js';
import { evaluateRenewRules } from '../loans/renew-rules.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getSettings } from '../settings/settings.service.js';

const MAX_QUERY_KEYWORDS = 5;
const MAX_SYNOPSIS_CHARS = 500;
const SCHEDULE_HOLIDAY_LOOKAHEAD_DAYS = 366;

const STOPWORDS: ReadonlySet<string> = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'atau',
  'dengan',
  'pada',
  'adalah',
  'tentang',
  'buku',
  'cari',
  'carikan',
  'ada',
  'apa',
  'saja',
  'the',
  'and',
  'for',
  'of',
  'in',
  'to',
]);

export interface ChatBookSearchParams {
  query?: string;
  category?: string;
  author?: string;
  availableOnly?: boolean;
  limit?: number;
}

export interface ChatBookRackInfo {
  code: string;
  name: string;
  location: string | null;
}

export interface ChatBookSearchItem {
  id: string;
  title: string;
  author: string;
  publishYear: number | null;
  coverUrl: string | null;
  categories: string[];
  rack: ChatBookRackInfo | null;
  totalCopies: number;
  availableCopies: number;
  averageRating: number;
  reviewCount: number;
}

export interface ChatBookDetailItem {
  id: string;
  title: string;
  author: string;
  publisher: string | null;
  publishYear: number | null;
  isbn: string | null;
  synopsis: string | null;
  pages: number | null;
  language: string;
  coverUrl: string | null;
  categories: string[];
  rack: ChatBookRackInfo | null;
  copies: {
    total: number;
    available: number;
    borrowed: number;
    damaged: number;
    lost: number;
  };
  averageRating: number;
  reviewCount: number;
}

export interface ChatCategoryItem {
  name: string;
  description: string | null;
  bookCount: number;
}

export interface ChatScheduleDayItem {
  date: DateString;
  dayName: string;
  isOpen: boolean;
  openTime: string | null;
  closeTime: string | null;
  holidayName: string | null;
}

export interface ChatScheduleData {
  timezone: string;
  today: DateString;
  isOpenNow: boolean;
  nextOpenDate: DateString | null;
  days: ChatScheduleDayItem[];
  weeklyHours: Array<{
    dayName: string;
    isOpen: boolean;
    openTime: string | null;
    closeTime: string | null;
  }>;
}

const chatBookSelect = {
  id: true,
  title: true,
  author: true,
  publishYear: true,
  coverUrl: true,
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
          name: true,
        },
      },
    },
  },
  rack: {
    select: {
      code: true,
      name: true,
      location: true,
    },
  },
} satisfies Prisma.BookSelect;

export function extractSearchKeywords(rawQuery: string): string[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) {
    return [];
  }

  const rawTokens = normalized.split(/[^\p{L}\p{N}]+/u).filter((token) => token.length >= 2);
  const uniqueTokens = Array.from(new Set(rawTokens));
  const meaningful = uniqueTokens.filter((token) => !STOPWORDS.has(token));

  if (meaningful.length > 0) {
    return meaningful.slice(0, MAX_QUERY_KEYWORDS);
  }

  if (uniqueTokens.length > 0) {
    return uniqueTokens.slice(0, MAX_QUERY_KEYWORDS);
  }

  return normalized.length >= 1 ? [normalized] : [];
}

function buildTokenCondition(token: string): Prisma.BookWhereInput {
  return {
    OR: [
      { title: { contains: token, mode: 'insensitive' } },
      { author: { contains: token, mode: 'insensitive' } },
      { synopsis: { contains: token, mode: 'insensitive' } },
      { publisher: { contains: token, mode: 'insensitive' } },
      {
        categories: {
          some: {
            category: {
              name: { contains: token, mode: 'insensitive' },
            },
          },
        },
      },
    ],
  };
}

function buildBaseFilters(params: ChatBookSearchParams): Prisma.BookWhereInput[] {
  const filters: Prisma.BookWhereInput[] = [];

  if (params.category?.trim()) {
    filters.push({
      categories: {
        some: {
          category: {
            name: { contains: params.category.trim(), mode: 'insensitive' },
          },
        },
      },
    });
  }

  if (params.author?.trim()) {
    filters.push({
      author: { contains: params.author.trim(), mode: 'insensitive' },
    });
  }

  if (params.availableOnly) {
    filters.push({
      copies: {
        some: {
          status: 'AVAILABLE',
        },
      },
    });
  }

  return filters;
}

export async function searchBooksForChat(
  params: ChatBookSearchParams,
): Promise<ChatBookSearchItem[]> {
  const safeLimit = Math.min(
    Math.max(Math.trunc(params.limit ?? CHAT_LIMITS.MAX_BOOK_RESULTS), 1),
    CHAT_LIMITS.MAX_BOOK_RESULTS,
  );

  const baseFilters = buildBaseFilters(params);
  const keywords = params.query ? extractSearchKeywords(params.query) : [];

  const andConditions: Prisma.BookWhereInput[] = [
    ...baseFilters,
    ...keywords.map((token) => buildTokenCondition(token)),
  ];

  let rows = await prisma.book.findMany({
    where: andConditions.length > 0 ? { AND: andConditions } : {},
    select: chatBookSelect,
    orderBy: [{ averageRating: 'desc' }, { title: 'asc' }, { id: 'asc' }],
    take: safeLimit,
  });

  if (rows.length === 0 && keywords.length > 1) {
    const fallbackWhere: Prisma.BookWhereInput = {
      AND: [
        ...baseFilters,
        {
          OR: keywords.map((token) => buildTokenCondition(token)),
        },
      ],
    };

    rows = await prisma.book.findMany({
      where: fallbackWhere,
      select: chatBookSelect,
      orderBy: [{ averageRating: 'desc' }, { title: 'asc' }, { id: 'asc' }],
      take: safeLimit,
    });
  }

  const availableMap = await countAvailableByBookIds(rows.map((row) => row.id));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    author: row.author,
    publishYear: row.publishYear,
    coverUrl: row.coverUrl,
    categories: row.categories.map((entry) => entry.category.name),
    rack: row.rack
      ? {
          code: row.rack.code,
          name: row.rack.name,
          location: row.rack.location,
        }
      : null,
    totalCopies: row._count.copies,
    availableCopies: availableMap.get(row.id) ?? 0,
    averageRating: Number(row.averageRating),
    reviewCount: row.reviewCount,
  }));
}

function truncateSynopsis(synopsis: string | null): string | null {
  if (!synopsis) {
    return null;
  }
  const trimmed = synopsis.trim();
  if (trimmed.length <= MAX_SYNOPSIS_CHARS) {
    return trimmed;
  }
  return `${trimmed.slice(0, MAX_SYNOPSIS_CHARS - 3).trimEnd()}...`;
}

export async function getBookDetailForChat(bookId: string): Promise<ChatBookDetailItem | null> {
  const [book, groupedCopies] = await Promise.all([
    prisma.book.findUnique({
      where: { id: bookId },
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
        coverUrl: true,
        averageRating: true,
        reviewCount: true,
        categories: {
          select: {
            category: {
              select: {
                name: true,
              },
            },
          },
        },
        rack: {
          select: {
            code: true,
            name: true,
            location: true,
          },
        },
      },
    }),
    prisma.bookCopy.groupBy({
      by: ['status'],
      where: { bookId },
      _count: {
        _all: true,
      },
    }),
  ]);

  if (!book) {
    return null;
  }

  const copies = {
    total: 0,
    available: 0,
    borrowed: 0,
    damaged: 0,
    lost: 0,
  };

  for (const entry of groupedCopies) {
    const count = entry._count._all;
    copies.total += count;
    switch (entry.status) {
      case 'AVAILABLE':
        copies.available = count;
        break;
      case 'BORROWED':
        copies.borrowed = count;
        break;
      case 'DAMAGED':
        copies.damaged = count;
        break;
      case 'LOST':
        copies.lost = count;
        break;
    }
  }

  return {
    id: book.id,
    title: book.title,
    author: book.author,
    publisher: book.publisher,
    publishYear: book.publishYear,
    isbn: book.isbn,
    synopsis: truncateSynopsis(book.synopsis),
    pages: book.pages,
    language: book.language,
    coverUrl: book.coverUrl,
    categories: book.categories.map((entry) => entry.category.name),
    rack: book.rack
      ? {
          code: book.rack.code,
          name: book.rack.name,
          location: book.rack.location,
        }
      : null,
    copies,
    averageRating: Number(book.averageRating),
    reviewCount: book.reviewCount,
  };
}

export async function listCategoriesForChat(): Promise<ChatCategoryItem[]> {
  const rows = await prisma.category.findMany({
    select: {
      name: true,
      description: true,
      _count: {
        select: {
          books: true,
        },
      },
    },
    orderBy: [{ name: 'asc' }],
    take: 50,
  });

  return rows.map((row) => ({
    name: row.name,
    description: row.description,
    bookCount: row._count.books,
  }));
}

function displayDayOrder(dayOfWeek: number): number {
  return (dayOfWeek + 6) % 7;
}

function getDayName(dayOfWeek: number): string {
  return DAY_OF_WEEK_LABEL[dayOfWeek as DayOfWeek] ?? '';
}

export async function getScheduleForChat(daysCount = 7): Promise<ChatScheduleData> {
  const safeDays = Math.min(Math.max(Math.trunc(daysCount), 1), CHAT_LIMITS.MAX_SCHEDULE_DAYS);
  const currentNow = now();
  const today = todayLocal();
  const windowEnd = addCalendarDays(today, SCHEDULE_HOLIDAY_LOOKAHEAD_DAYS);

  const [hourRows, holidayRows] = await Promise.all([
    prisma.operatingHour.findMany({
      select: {
        dayOfWeek: true,
        isOpen: true,
        openTime: true,
        closeTime: true,
      },
    }),
    prisma.holiday.findMany({
      where: {
        date: {
          gte: dateStringToUtcDate(today),
          lte: dateStringToUtcDate(windowEnd),
        },
      },
      select: {
        date: true,
        name: true,
      },
      orderBy: { date: 'asc' },
    }),
  ]);

  const holidayInputs = holidayRows.map((row) => ({
    date: utcDateToDateString(row.date),
    name: row.name,
  }));

  const holidayByDate = new Map<DateString, string>(
    holidayInputs.map((item) => [item.date, item.name]),
  );

  const hourByDay = new Map(hourRows.map((row) => [row.dayOfWeek, row]));
  const calendar = buildOperatingCalendar(
    hourRows,
    holidayInputs.map((item) => item.date),
  );

  const status = getOperatingStatus(currentNow, env.APP_TIMEZONE, hourRows, holidayInputs);

  const days: ChatScheduleDayItem[] = [];
  for (let offset = 0; offset < safeDays; offset += 1) {
    const date = addCalendarDays(today, offset);
    const dayOfWeek: DayOfWeek = getDayOfWeek(date);
    const hour = hourByDay.get(dayOfWeek);
    const holidayName = holidayByDate.get(date) ?? null;
    const isOpen = isOperationalDay(date, calendar);

    days.push({
      date,
      dayName: getDayName(dayOfWeek),
      isOpen,
      openTime: isOpen && hour ? hour.openTime : null,
      closeTime: isOpen && hour ? hour.closeTime : null,
      holidayName,
    });
  }

  const weeklyHours = [...hourRows]
    .sort((a, b) => displayDayOrder(a.dayOfWeek) - displayDayOrder(b.dayOfWeek))
    .map((row) => ({
      dayName: getDayName(row.dayOfWeek),
      isOpen: row.isOpen,
      openTime: row.isOpen ? row.openTime : null,
      closeTime: row.isOpen ? row.closeTime : null,
    }));

  return {
    timezone: env.APP_TIMEZONE,
    today,
    isOpenNow: status.isOpenNow,
    nextOpenDate: status.nextOpenDate,
    days,
    weeklyHours,
  };
}

export interface ChatMemberActiveLoanItem {
  loanCode: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  borrowedDate: DateString;
  dueDate: DateString;
  isOverdue: boolean;
  remainingOperationalDays: number;
  overdueOperationalDays: number;
  estimatedLateFine: number;
  estimatedLateFineFormatted: string;
  renewalCount: number;
  maxRenewals: number;
  canRenew: boolean;
  renewBlockReason: string | null;
}

export interface ChatMemberActiveLoansData {
  today: DateString;
  totalActiveLoans: number;
  overdueCount: number;
  loans: ChatMemberActiveLoanItem[];
}

export interface ChatMemberFineItem {
  receiptNumber: string | null;
  loanCode: string;
  bookId: string;
  bookTitle: string;
  type: FineType;
  typeLabel: string;
  status: FineStatus;
  statusLabel: string;
  overdueDays: number;
  amount: number;
  amountFormatted: string;
  createdDate: DateString;
  paidDate: DateString | null;
}

export interface ChatMemberFinesData {
  filterStatus: FineStatus;
  unpaidCount: number;
  unpaidTotal: number;
  unpaidTotalFormatted: string;
  fines: ChatMemberFineItem[];
}

export async function getActiveLoansForMember(
  memberId: string,
): Promise<ChatMemberActiveLoansData> {
  const today = todayLocal();

  const [member, loans, unpaidFinesAgg, settings, calendar] = await Promise.all([
    prisma.user.findUnique({
      where: { id: memberId },
      select: { id: true, status: true },
    }),
    prisma.loan.findMany({
      where: {
        memberId,
        status: 'BORROWED',
      },
      select: {
        id: true,
        loanCode: true,
        borrowedAt: true,
        dueDate: true,
        status: true,
        renewalCount: true,
        bookCopy: {
          select: {
            book: {
              select: {
                id: true,
                title: true,
                author: true,
              },
            },
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { borrowedAt: 'asc' }],
      take: 50,
    }),
    prisma.fine.aggregate({
      where: { memberId, status: 'UNPAID' },
      _sum: { amount: true },
    }),
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const memberStatus = member?.status ?? 'SUSPENDED';
  const unpaidFinesTotal = unpaidFinesAgg._sum.amount ?? 0;

  const dueDatesById = new Map<string, DateString>(
    loans.map((loan) => [loan.id, utcDateToDateString(loan.dueDate)]),
  );

  const overdueLoanIds = new Set<string>();
  for (const [id, dueDateStr] of dueDatesById) {
    if (compareDateStrings(today, dueDateStr) > 0) {
      overdueLoanIds.add(id);
    }
  }

  const items: ChatMemberActiveLoanItem[] = loans.map((loan) => {
    const dueDateStr = dueDatesById.get(loan.id) ?? utcDateToDateString(loan.dueDate);
    const isOverdue = overdueLoanIds.has(loan.id);
    const overdueOperationalDays = isOverdue
      ? countOverdueOperationalDays(dueDateStr, today, calendar)
      : 0;
    const remainingOperationalDays = isOverdue
      ? 0
      : countOverdueOperationalDays(today, dueDateStr, calendar);
    const estimatedLateFine = calculateLateFine(overdueOperationalDays, settings.lateFinePerDay);
    const otherOverdueLoansCount = overdueLoanIds.size - (isOverdue ? 1 : 0);

    const renewEval = evaluateRenewRules({
      loanStatus: loan.status,
      memberStatus,
      today,
      dueDate: dueDateStr,
      renewalCount: loan.renewalCount,
      maxRenewals: settings.maxRenewals,
      unpaidFinesTotal,
      otherOverdueLoansCount,
    });

    return {
      loanCode: loan.loanCode,
      bookId: loan.bookCopy.book.id,
      bookTitle: loan.bookCopy.book.title,
      bookAuthor: loan.bookCopy.book.author,
      borrowedDate: toLocalDateString(loan.borrowedAt, env.APP_TIMEZONE),
      dueDate: dueDateStr,
      isOverdue,
      remainingOperationalDays,
      overdueOperationalDays,
      estimatedLateFine,
      estimatedLateFineFormatted: formatRupiah(estimatedLateFine),
      renewalCount: loan.renewalCount,
      maxRenewals: settings.maxRenewals,
      canRenew: renewEval.canRenew,
      renewBlockReason: renewEval.firstBlockReason?.message ?? null,
    };
  });

  return {
    today,
    totalActiveLoans: items.length,
    overdueCount: overdueLoanIds.size,
    loans: items,
  };
}

export async function getFinesForMember(
  memberId: string,
  status: FineStatus = 'UNPAID',
): Promise<ChatMemberFinesData> {
  const [rows, unpaidAgg] = await Promise.all([
    prisma.fine.findMany({
      where: {
        memberId,
        status,
      },
      select: {
        receiptNumber: true,
        type: true,
        overdueDays: true,
        amount: true,
        status: true,
        paidAt: true,
        createdAt: true,
        loan: {
          select: {
            loanCode: true,
            bookCopy: {
              select: {
                book: {
                  select: {
                    id: true,
                    title: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 10,
    }),
    prisma.fine.aggregate({
      where: {
        memberId,
        status: 'UNPAID',
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  const unpaidTotal = unpaidAgg._sum.amount ?? 0;

  return {
    filterStatus: status,
    unpaidCount: unpaidAgg._count._all,
    unpaidTotal,
    unpaidTotalFormatted: formatRupiah(unpaidTotal),
    fines: rows.map((row) => ({
      receiptNumber: row.receiptNumber,
      loanCode: row.loan.loanCode,
      bookId: row.loan.bookCopy.book.id,
      bookTitle: row.loan.bookCopy.book.title,
      type: row.type,
      typeLabel: FINE_TYPE_LABEL[row.type],
      status: row.status,
      statusLabel: FINE_STATUS_LABEL[row.status],
      overdueDays: row.overdueDays,
      amount: row.amount,
      amountFormatted: formatRupiah(row.amount),
      createdDate: toLocalDateString(row.createdAt, env.APP_TIMEZONE),
      paidDate: row.paidAt ? toLocalDateString(row.paidAt, env.APP_TIMEZONE) : null,
    })),
  };
}
