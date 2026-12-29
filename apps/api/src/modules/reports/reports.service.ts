import {
  buildPaginationMeta,
  CSV_MAX_ROWS,
  diffCalendarDays,
  FINE_STATUS_LABEL,
  FINE_TYPE_LABEL,
  formatDateId,
  formatRupiah,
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
import { toCsvReport, type CsvColumn } from '../../utils/csv.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getSettings } from '../settings/settings.service.js';
import * as reportsRepo from './reports.repository.js';

const MAX_REPORT_RANGE_DAYS = 366;
const EMPTY_CSV_CELL = '—';

function formatExportTimestampWib(date: Date): string {
  const localDate = formatDateId(toLocalDateString(date, env.APP_TIMEZONE));
  const localTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: env.APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${localDate}, ${localTime} WIB`;
}

function formatPeriodRange(from: string, to: string): string {
  return `${formatDateId(from)} s/d ${formatDateId(to)}`;
}

function formatPercentId(part: number, total: number): string {
  if (total <= 0) {
    return '0,0%';
  }
  return `${((part / total) * 100).toFixed(1).replace('.', ',')}%`;
}

function buildLibrarySubtitle(libraryName: string, libraryAddress: string): string {
  const addr = libraryAddress.trim();
  return addr ? `${libraryName} — ${addr}` : libraryName;
}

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

function getLoanTimelinessLabel(row: LoanReportRow, todayDate: string): string {
  const dueDateStr = utcDateToDateString(row.dueDate);
  if (row.status === 'BORROWED') {
    return todayDate > dueDateStr ? 'Terlambat (Overdue)' : 'Dalam Masa Pinjam';
  }
  if (!row.returnedAt) {
    return EMPTY_CSV_CELL;
  }
  const returnedDateStr = toLocalDateString(row.returnedAt, env.APP_TIMEZONE);
  return returnedDateStr > dueDateStr ? 'Kembali Terlambat' : 'Tepat Waktu';
}

function buildLoanCsvColumns(todayDate: string): ReadonlyArray<CsvColumn<LoanReportRow>> {
  return [
    { header: 'No.', value: (_r, idx) => idx + 1 },
    { header: 'Kode Pinjam', value: (r) => r.loanCode },
    {
      header: 'Tgl. Pinjam',
      value: (r) => formatDateId(toLocalDateString(r.borrowedAt, env.APP_TIMEZONE)),
    },
    { header: 'Tgl. Jatuh Tempo', value: (r) => formatDateId(utcDateToDateString(r.dueDate)) },
    {
      header: 'Tgl. Kembali',
      value: (r) =>
        r.returnedAt
          ? formatDateId(toLocalDateString(r.returnedAt, env.APP_TIMEZONE))
          : EMPTY_CSV_CELL,
    },
    { header: 'Status Pinjaman', value: (r) => LOAN_STATUS_CSV_LABEL[r.status] },
    { header: 'Status Ketepatan', value: (r) => getLoanTimelinessLabel(r, todayDate) },
    { header: 'Nama Anggota', value: (r) => r.member.name },
    { header: 'Kode QR Anggota', value: (r) => r.member.memberQrCode ?? EMPTY_CSV_CELL },
    { header: 'Judul Buku', value: (r) => r.bookCopy.book.title },
    { header: 'Kode QR Eksemplar', value: (r) => r.bookCopy.qrCode },
    {
      header: 'Kondisi Pengembalian',
      value: (r) =>
        r.returnCondition ? RETURN_CONDITION_LABEL[r.returnCondition] : EMPTY_CSV_CELL,
    },
    { header: 'Jml. Perpanjangan', value: (r) => r.renewalCount },
    { header: 'Petugas Peminjaman', value: (r) => r.borrowedByStaff.name },
    { header: 'Petugas Pengembalian', value: (r) => r.returnedByStaff?.name ?? EMPTY_CSV_CELL },
  ];
}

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

  const [rows, settings, staffFilter] = await Promise.all([
    prisma.loan.findMany({
      where,
      take: CSV_MAX_ROWS + 1,
      orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
      select: loanReportSelect,
    }),
    getSettings(prisma),
    query.staffId
      ? prisma.user.findUnique({ where: { id: query.staffId }, select: { name: true } })
      : Promise.resolve(null),
  ]);

  const truncated = rows.length > CSV_MAX_ROWS;
  const limited = truncated ? rows.slice(0, CSV_MAX_ROWS) : rows;
  const today = todayLocal();

  let borrowedOnTimeCount = 0;
  let borrowedOverdueCount = 0;
  let returnedCount = 0;
  let totalRenewals = 0;

  for (const row of limited) {
    totalRenewals += row.renewalCount;
    if (row.status === 'BORROWED') {
      if (today > utcDateToDateString(row.dueDate)) {
        borrowedOverdueCount += 1;
      } else {
        borrowedOnTimeCount += 1;
      }
    } else {
      returnedCount += 1;
    }
  }

  const recordCountNote = truncated
    ? `${String(limited.length)} transaksi (dibatasi maksimal ${String(CSV_MAX_ROWS)} baris)`
    : `${String(limited.length)} transaksi`;

  return {
    csv: toCsvReport({
      title: 'LAPORAN TRANSAKSI PEMINJAMAN & PENGEMBALIAN BUKU',
      subtitle: buildLibrarySubtitle(settings.libraryName, settings.libraryAddress),
      metadataTitle: '[A] INFORMASI LAPORAN',
      metadataHeaders: ['Parameter Laporan', 'Keterangan'],
      metadataRows: [
        ['Nama Perpustakaan', settings.libraryName],
        ['Alamat Perpustakaan', settings.libraryAddress.trim() || EMPTY_CSV_CELL],
        ['Periode Laporan', formatPeriodRange(query.from, query.to)],
        ['Filter Status', query.status ? LOAN_STATUS_CSV_LABEL[query.status] : 'Semua Status'],
        ['Filter Petugas', staffFilter?.name ?? 'Semua Petugas'],
        ['Jumlah Data Tereksport', recordCountNote],
        ['Waktu Ekspor', formatExportTimestampWib(now())],
      ],
      summaryTitle: '[B] RINGKASAN REKAPITULASI PEMINJAMAN',
      summaryHeaders: ['Kategori Status Pinjaman', 'Jumlah Transaksi', 'Persentase', 'Keterangan'],
      summaryRows: [
        [
          'Sedang Dipinjam (Dalam Masa Pinjam)',
          borrowedOnTimeCount,
          formatPercentId(borrowedOnTimeCount, limited.length),
          'Belum melewati tanggal jatuh tempo',
        ],
        [
          'Sedang Dipinjam (Terlambat / Overdue)',
          borrowedOverdueCount,
          formatPercentId(borrowedOverdueCount, limited.length),
          'Melewati jatuh tempo dan belum dikembalikan',
        ],
        [
          'Sudah Dikembalikan',
          returnedCount,
          formatPercentId(returnedCount, limited.length),
          'Transaksi selesai dikembalikan',
        ],
        [
          'TOTAL TRANSAKSI',
          limited.length,
          limited.length > 0 ? '100,0%' : '0,0%',
          `Total perpanjangan tercatat: ${String(totalRenewals)} kali`,
        ],
      ],
      dataSectionTitle: '[C] DAFTAR RINCIAN TRANSAKSI PEMINJAMAN',
      columns: buildLoanCsvColumns(today),
      rows: limited,
      emptyMessage: 'Tidak ada transaksi peminjaman pada periode dan filter yang dipilih',
      footerRow: [
        'TOTAL',
        `${String(limited.length)} transaksi`,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        totalRenewals,
        '',
        '',
      ],
    }),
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
  member: { select: { name: true, memberQrCode: true } },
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
  { header: 'No.', value: (_r, idx) => idx + 1 },
  { header: 'No. Struk', value: (r) => r.receiptNumber ?? EMPTY_CSV_CELL },
  { header: 'Kode Pinjam', value: (r) => r.loan.loanCode },
  {
    header: 'Tgl. Denda',
    value: (r) => formatDateId(toLocalDateString(r.createdAt, env.APP_TIMEZONE)),
  },
  { header: 'Nama Anggota', value: (r) => r.member.name },
  { header: 'Kode QR Anggota', value: (r) => r.member.memberQrCode ?? EMPTY_CSV_CELL },
  { header: 'Judul Buku', value: (r) => r.loan.bookCopy.book.title },
  { header: 'Jenis Denda', value: (r) => FINE_TYPE_LABEL[r.type] },
  { header: 'Hari Terlambat', value: (r) => r.overdueDays },
  { header: 'Nominal Denda (Rp)', value: (r) => r.amount },
  { header: 'Nominal Terformat', value: (r) => formatRupiah(r.amount) },
  { header: 'Status Pembayaran', value: (r) => FINE_STATUS_LABEL[r.status] },
  {
    header: 'Tgl. Pelunasan',
    value: (r) =>
      r.paidAt ? formatDateId(toLocalDateString(r.paidAt, env.APP_TIMEZONE)) : EMPTY_CSV_CELL,
  },
  {
    header: 'Petugas Pemroses',
    value: (r) => r.paidByStaff?.name ?? r.waivedByAdmin?.name ?? EMPTY_CSV_CELL,
  },
  { header: 'Alasan Pembebasan', value: (r) => r.waiveReason ?? EMPTY_CSV_CELL },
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

  const [rows, settings] = await Promise.all([
    prisma.fine.findMany({
      where,
      take: CSV_MAX_ROWS + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: fineReportSelect,
    }),
    getSettings(prisma),
  ]);

  const truncated = rows.length > CSV_MAX_ROWS;
  const limited = truncated ? rows.slice(0, CSV_MAX_ROWS) : rows;

  let paidCount = 0;
  let paidAmount = 0;
  let unpaidCount = 0;
  let unpaidAmount = 0;
  let waivedCount = 0;
  let waivedAmount = 0;
  let totalOverdueDays = 0;

  for (const row of limited) {
    totalOverdueDays += row.overdueDays;
    if (row.status === 'PAID') {
      paidCount += 1;
      paidAmount += row.amount;
    } else if (row.status === 'UNPAID') {
      unpaidCount += 1;
      unpaidAmount += row.amount;
    } else {
      waivedCount += 1;
      waivedAmount += row.amount;
    }
  }

  const totalAmount = paidAmount + unpaidAmount + waivedAmount;
  const recordCountNote = truncated
    ? `${String(limited.length)} denda (dibatasi maksimal ${String(CSV_MAX_ROWS)} baris)`
    : `${String(limited.length)} denda`;

  return {
    csv: toCsvReport({
      title: 'LAPORAN DENDA & PENDAPATAN PERPUSTAKAAN',
      subtitle: buildLibrarySubtitle(settings.libraryName, settings.libraryAddress),
      metadataTitle: '[A] INFORMASI LAPORAN',
      metadataHeaders: ['Parameter Laporan', 'Keterangan'],
      metadataRows: [
        ['Nama Perpustakaan', settings.libraryName],
        ['Alamat Perpustakaan', settings.libraryAddress.trim() || EMPTY_CSV_CELL],
        ['Periode Laporan', formatPeriodRange(query.from, query.to)],
        ['Filter Status Denda', query.status ? FINE_STATUS_LABEL[query.status] : 'Semua Status'],
        ['Filter Jenis Denda', query.type ? FINE_TYPE_LABEL[query.type] : 'Semua Jenis'],
        ['Jumlah Data Tereksport', recordCountNote],
        ['Waktu Ekspor', formatExportTimestampWib(now())],
      ],
      summaryTitle: '[B] RINGKASAN DENDA & PENDAPATAN',
      summaryHeaders: [
        'Kategori Status Denda',
        'Jumlah Transaksi',
        'Total Nominal (Rp)',
        'Nominal Terformat',
      ],
      summaryRows: [
        ['Denda Lunas (Pendapatan Diterima)', paidCount, paidAmount, formatRupiah(paidAmount)],
        ['Denda Belum Lunas (Tunggakan)', unpaidCount, unpaidAmount, formatRupiah(unpaidAmount)],
        ['Denda Dibebaskan (Waived)', waivedCount, waivedAmount, formatRupiah(waivedAmount)],
        ['TOTAL KESELURUHAN', limited.length, totalAmount, formatRupiah(totalAmount)],
      ],
      dataSectionTitle: '[C] DAFTAR RINCIAN TRANSAKSI DENDA',
      columns: FINE_CSV_COLUMNS,
      rows: limited,
      emptyMessage: 'Tidak ada data denda pada periode dan filter yang dipilih',
      footerRow: [
        'TOTAL',
        `${String(limited.length)} denda`,
        '',
        '',
        '',
        '',
        '',
        '',
        totalOverdueDays,
        totalAmount,
        formatRupiah(totalAmount),
        '',
        '',
        '',
        '',
      ],
    }),
    filename: `laporan-denda-${query.from}_${query.to}.csv`,
    truncated,
  };
}
