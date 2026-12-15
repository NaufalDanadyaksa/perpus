import {
  buildPaginationMeta,
  CSV_MAX_ROWS,
  diffCalendarDays,
  FINE_STATUS_LABEL,
  FINE_TYPE_LABEL,
  RETURN_CONDITION_LABEL,
  toLocalDateString,
  toSkipTake,
  utcDateToDateString,
  type DashboardDto,
  type DashboardQuery,
  type FineReportQuery,
  type LoanReportQuery,
  type PaginatedMeta,
} from '@perpus/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { now, todayLocal } from '../../lib/clock.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { toCsv, type CsvColumn } from '../../utils/csv.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getSettings } from '../settings/settings.service.js';
import * as reportsRepo from './reports.repository.js';

const MAX_REPORT_RANGE_DAYS = 366;

function assertValidReportRange(from: string, to: string): void {
  if (diffCalendarDays(from, to) > MAX_REPORT_RANGE_DAYS) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Rentang laporan maksimal ${String(MAX_REPORT_RANGE_DAYS)} hari`,
      [{ path: 'to', message: `Rentang tanggal maksimal ${String(MAX_REPORT_RANGE_DAYS)} hari` }],
    );
  }
}

export async function getDashboard(
  actor: AuthRequestUser,
  query: DashboardQuery,
): Promise<DashboardDto> {
  const today = todayLocal();
  const currentNow = now();
  const [settings, calendar] = await Promise.all([
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const [kpiRaw, trend, topBooks, overdueLoans] = await Promise.all([
    reportsRepo.getKpis(today),
    reportsRepo.getTrend(query.range, today),
    reportsRepo.getTopBooks(currentNow, 10, 90),
    reportsRepo.getOverdueList(today, calendar, settings.lateFinePerDay, 20),
  ]);

  // Keputusan D14: Staff tidak menerima KPI pendapatan denda bulan berjalan
  const includeRevenue = actor.role === 'ADMIN';

  return {
    kpi: reportsRepo.buildDashboardKpi(kpiRaw, includeRevenue),
    trend,
    topBooks,
    overdueLoans,
  };
}

const loanReportSelect = {
  id: true,
  loanCode: true,
  borrowedAt: true,
  dueDate: true,
  returnedAt: true,
  status: true,
  returnCondition: true,
  renewalCount: true,
  member: {
    select: {
      name: true,
      memberQrCode: true,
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
  borrowedByStaff: {
    select: { name: true },
  },
  returnedByStaff: {
    select: { name: true },
  },
} satisfies Prisma.LoanSelect;

type LoanReportRow = Prisma.LoanGetPayload<{ select: typeof loanReportSelect }>;

export interface LoanReportItem {
  id: string;
  loanCode: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt: string | null;
  status: LoanReportRow['status'];
  memberName: string;
  memberQrCode: string | null;
  bookTitle: string;
  copyQrCode: string;
  borrowedByStaffName: string;
  returnedByStaffName: string | null;
  returnCondition: LoanReportRow['returnCondition'];
  renewalCount: number;
}

function toLoanReportItem(row: LoanReportRow): LoanReportItem {
  return {
    id: row.id,
    loanCode: row.loanCode,
    borrowedAt: row.borrowedAt.toISOString(),
    dueDate: utcDateToDateString(row.dueDate),
    returnedAt: row.returnedAt ? row.returnedAt.toISOString() : null,
    status: row.status,
    memberName: row.member.name,
    memberQrCode: row.member.memberQrCode,
    bookTitle: row.bookCopy.book.title,
    copyQrCode: row.bookCopy.qrCode,
    borrowedByStaffName: row.borrowedByStaff.name,
    returnedByStaffName: row.returnedByStaff?.name ?? null,
    returnCondition: row.returnCondition,
    renewalCount: row.renewalCount,
  };
}

const LOAN_STATUS_CSV_LABEL: Readonly<Record<LoanReportRow['status'], string>> = {
  BORROWED: 'Dipinjam',
  RETURNED: 'Dikembalikan',
};

const LOAN_CSV_COLUMNS: ReadonlyArray<CsvColumn<LoanReportRow>> = [
  { header: 'Kode Pinjam', value: (r) => r.loanCode },
  { header: 'Tanggal Pinjam', value: (r) => toLocalDateString(r.borrowedAt, env.APP_TIMEZONE) },
  { header: 'Jatuh Tempo', value: (r) => utcDateToDateString(r.dueDate) },
  {
    header: 'Tanggal Kembali',
    value: (r) => (r.returnedAt ? toLocalDateString(r.returnedAt, env.APP_TIMEZONE) : ''),
  },
  { header: 'Status', value: (r) => LOAN_STATUS_CSV_LABEL[r.status] },
  { header: 'Member', value: (r) => r.member.name },
  { header: 'Kode QR Member', value: (r) => r.member.memberQrCode ?? '' },
  { header: 'Judul', value: (r) => r.bookCopy.book.title },
  { header: 'Kode QR Eksemplar', value: (r) => r.bookCopy.qrCode },
  { header: 'Petugas Pinjam', value: (r) => r.borrowedByStaff.name },
  { header: 'Petugas Kembali', value: (r) => r.returnedByStaff?.name ?? '' },
  {
    header: 'Kondisi',
    value: (r) => (r.returnCondition ? RETURN_CONDITION_LABEL[r.returnCondition] : ''),
  },
  { header: 'Perpanjangan', value: (r) => r.renewalCount },
];

function buildLoanReportWhere(query: LoanReportQuery): Prisma.LoanWhereInput {
  return {
    borrowedAt: {
      gte: new Date(`${query.from}T00:00:00.000+07:00`),
      lte: new Date(`${query.to}T23:59:59.999+07:00`),
    },
    ...(query.status ? { status: query.status } : {}),
    ...(query.staffId
      ? {
          OR: [{ borrowedByStaffId: query.staffId }, { returnedByStaffId: query.staffId }],
        }
      : {}),
  };
}

export async function getLoanReport(
  query: LoanReportQuery,
): Promise<{ items: LoanReportItem[]; meta: PaginatedMeta }> {
  assertValidReportRange(query.from, query.to);
  const where = buildLoanReportWhere(query);
  const { skip, take } = toSkipTake(query.page, query.limit);

  const [total, rows] = await Promise.all([
    prisma.loan.count({ where }),
    prisma.loan.findMany({
      where,
      skip,
      take,
      orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
      select: loanReportSelect,
    }),
  ]);

  return {
    items: rows.map(toLoanReportItem),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function exportLoanReportCsv(
  query: LoanReportQuery,
): Promise<{ csv: string; filename: string; truncated: boolean }> {
  assertValidReportRange(query.from, query.to);
  const where = buildLoanReportWhere(query);

  const rows = await prisma.loan.findMany({
    where,
    take: CSV_MAX_ROWS + 1,
    orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
    select: loanReportSelect,
  });

  const truncated = rows.length > CSV_MAX_ROWS;
  const limited = truncated ? rows.slice(0, CSV_MAX_ROWS) : rows;

  return {
    csv: toCsv(LOAN_CSV_COLUMNS, limited),
    filename: `laporan-peminjaman-${query.from}_${query.to}.csv`,
    truncated,
  };
}

const fineReportSelect = {
  id: true,
  receiptNumber: true,
  type: true,
  overdueDays: true,
  amount: true,
  status: true,
  paidAt: true,
  waiveReason: true,
  createdAt: true,
  member: { select: { name: true } },
  loan: {
    select: {
      loanCode: true,
      bookCopy: {
        select: {
          book: { select: { title: true } },
        },
      },
    },
  },
  paidByStaff: { select: { name: true } },
  waivedByAdmin: { select: { name: true } },
} satisfies Prisma.FineSelect;

type FineReportRow = Prisma.FineGetPayload<{ select: typeof fineReportSelect }>;

export interface FineReportItem {
  id: string;
  receiptNumber: string | null;
  loanCode: string;
  memberName: string;
  bookTitle: string;
  type: FineReportRow['type'];
  overdueDays: number;
  amount: number;
  status: FineReportRow['status'];
  paidAt: string | null;
  staffName: string | null;
  waiveReason: string | null;
  createdAt: string;
}

export interface FineReportTotals {
  unpaid: { count: number; amount: number };
  paid: { count: number; amount: number };
  waived: { count: number; amount: number };
  overall: { count: number; amount: number };
}

function toFineReportItem(row: FineReportRow): FineReportItem {
  return {
    id: row.id,
    receiptNumber: row.receiptNumber,
    loanCode: row.loan.loanCode,
    memberName: row.member.name,
    bookTitle: row.loan.bookCopy.book.title,
    type: row.type,
    overdueDays: row.overdueDays,
    amount: row.amount,
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    staffName: row.paidByStaff?.name ?? row.waivedByAdmin?.name ?? null,
    waiveReason: row.waiveReason,
    createdAt: row.createdAt.toISOString(),
  };
}

const FINE_CSV_COLUMNS: ReadonlyArray<CsvColumn<FineReportRow>> = [
  { header: 'No. Struk', value: (r) => r.receiptNumber ?? '' },
  { header: 'Tanggal', value: (r) => toLocalDateString(r.createdAt, env.APP_TIMEZONE) },
  { header: 'Member', value: (r) => r.member.name },
  { header: 'Judul', value: (r) => r.loan.bookCopy.book.title },
  { header: 'Tipe', value: (r) => FINE_TYPE_LABEL[r.type] },
  { header: 'Hari Telat', value: (r) => r.overdueDays },
  { header: 'Nominal', value: (r) => r.amount },
  { header: 'Status', value: (r) => FINE_STATUS_LABEL[r.status] },
  {
    header: 'Dibayar Pada',
    value: (r) => (r.paidAt ? toLocalDateString(r.paidAt, env.APP_TIMEZONE) : ''),
  },
  {
    header: 'Petugas',
    value: (r) => r.paidByStaff?.name ?? r.waivedByAdmin?.name ?? '',
  },
  { header: 'Alasan Pembebasan', value: (r) => r.waiveReason ?? '' },
];

function buildFineReportBaseWhere(query: FineReportQuery): Prisma.FineWhereInput {
  return {
    createdAt: {
      gte: new Date(`${query.from}T00:00:00.000+07:00`),
      lte: new Date(`${query.to}T23:59:59.999+07:00`),
    },
    ...(query.type ? { type: query.type } : {}),
  };
}

export async function getFineReport(
  query: FineReportQuery,
): Promise<{ items: FineReportItem[]; totals: FineReportTotals; meta: PaginatedMeta }> {
  assertValidReportRange(query.from, query.to);
  const baseWhere = buildFineReportBaseWhere(query);
  const listWhere: Prisma.FineWhereInput = {
    ...baseWhere,
    ...(query.status ? { status: query.status } : {}),
  };
  const { skip, take } = toSkipTake(query.page, query.limit);

  const [total, rows, grouped] = await Promise.all([
    prisma.fine.count({ where: listWhere }),
    prisma.fine.findMany({
      where: listWhere,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: fineReportSelect,
    }),
    prisma.fine.groupBy({
      by: ['status'],
      where: listWhere,
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);

  const totals: FineReportTotals = {
    unpaid: { count: 0, amount: 0 },
    paid: { count: 0, amount: 0 },
    waived: { count: 0, amount: 0 },
    overall: { count: 0, amount: 0 },
  };

  for (const row of grouped) {
    const count = row._count._all;
    const amount = row._sum.amount ?? 0;
    if (row.status === 'UNPAID') {
      totals.unpaid = { count, amount };
    } else if (row.status === 'PAID') {
      totals.paid = { count, amount };
    } else {
      totals.waived = { count, amount };
    }
    totals.overall.count += count;
    totals.overall.amount += amount;
  }

  return {
    items: rows.map(toFineReportItem),
    totals,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function exportFineReportCsv(
  query: FineReportQuery,
): Promise<{ csv: string; filename: string; truncated: boolean }> {
  assertValidReportRange(query.from, query.to);
  const baseWhere = buildFineReportBaseWhere(query);
  const where: Prisma.FineWhereInput = {
    ...baseWhere,
    ...(query.status ? { status: query.status } : {}),
  };

  const rows = await prisma.fine.findMany({
    where,
    take: CSV_MAX_ROWS + 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: fineReportSelect,
  });

  const truncated = rows.length > CSV_MAX_ROWS;
  const limited = truncated ? rows.slice(0, CSV_MAX_ROWS) : rows;

  return {
    csv: toCsv(FINE_CSV_COLUMNS, limited),
    filename: `laporan-denda-${query.from}_${query.to}.csv`,
    truncated,
  };
}
