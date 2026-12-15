import {
  addOperationalDays,
  buildPaginationMeta,
  calculateLateFine,
  calculateReturnFines,
  compareDateStrings,
  countOverdueOperationalDays,
  dateStringToUtcDate,
  ERROR_CODES,
  formatDateId,
  formatRupiah,
  isValidQrCode,
  RETURN_CONDITION_TO_COPY_STATUS,
  toSkipTake,
  utcDateToDateString,
  type BorrowInput,
  type CopyStatus,
  type ErrorCode,
  type ListLoansQuery,
  type LoanDetailDto,
  type LoanDto,
  type PaginatedMeta,
  type ReturnInput,
  type ReturnPreviewDto,
  type ReturnResultDto,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { now, todayLocal } from '../../lib/clock.js';
import { nextDocumentNumbers } from '../../lib/document-number.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { recordAudit } from '../audit-logs/audit.service.js';
import {
  notify,
  notifyMany,
  type CreateNotificationInput,
} from '../notifications/notification.service.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getSettings } from '../settings/settings.service.js';
import {
  fineListInclude,
  loanDetailInclude,
  loanListInclude,
  toFineDto,
  toLoanDetailDto,
  toLoanDto,
} from './loans.mapper.js';
import { assertCanBorrow, evaluateMemberEligibility } from './member-eligibility.service.js';

const COPY_UNAVAILABLE_MESSAGE: Readonly<Record<Exclude<CopyStatus, 'AVAILABLE'>, string>> = {
  BORROWED: 'sedang dipinjam',
  DAMAGED: 'dalam kondisi rusak',
  LOST: 'berstatus hilang',
};

interface RenewRule {
  code: ErrorCode;
  isBlocked: boolean;
  message: string;
}

export async function borrowLoans(
  actor: AuthRequestUser,
  input: BorrowInput,
  ip: string | null,
): Promise<LoanDto[]> {
  const today = todayLocal();
  const currentNow = now();
  const [settings, calendar] = await Promise.all([
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  try {
    const createdRows = await prisma.$transaction(
      async (tx) => {
        // 1. Kunci baris member agar transaksi paralel tidak melewati kuota
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "users" WHERE "id" = ${input.memberId}::uuid FOR UPDATE
        `;
        if (locked.length === 0) {
          throw new AppError('NOT_FOUND', 'Member tidak ditemukan');
        }

        // 2. Evaluasi kelayakan member
        const { eligibility } = await evaluateMemberEligibility(tx, input.memberId, {
          today,
          settings,
          calendar,
        });
        assertCanBorrow(eligibility);

        // 3. Cek kuota terhadap jumlah eksemplar diminta
        if (input.bookCopyIds.length > eligibility.remainingQuota) {
          throw new AppError(
            'BORROW_QUOTA_EXCEEDED',
            `Batas maksimal peminjaman telah tercapai (sisa kuota ${String(eligibility.remainingQuota)} buku)`,
          );
        }

        // 4. Ambil seluruh eksemplar dalam 1 query
        const copies = await tx.bookCopy.findMany({
          where: { id: { in: input.bookCopyIds } },
          select: {
            id: true,
            qrCode: true,
            status: true,
            bookId: true,
            book: { select: { id: true, title: true } },
          },
        });

        const copyById = new Map(copies.map((c) => [c.id, c]));
        const missingIds = input.bookCopyIds.filter((id) => !copyById.has(id));
        if (missingIds.length > 0) {
          throw new AppError(
            'NOT_FOUND',
            'Sebagian eksemplar buku tidak ditemukan',
            missingIds.map((copyId) => ({ copyId, message: 'Eksemplar tidak ditemukan' })),
          );
        }

        // Cek status AVAILABLE menggunakan mapping table
        const unavailableDetails: Array<{ copyId: string; qrCode: string; message: string }> = [];
        for (const id of input.bookCopyIds) {
          const copy = copyById.get(id);
          if (copy && copy.status !== 'AVAILABLE') {
            const statusMsg = COPY_UNAVAILABLE_MESSAGE[copy.status];
            unavailableDetails.push({
              copyId: copy.id,
              qrCode: copy.qrCode,
              message: `Eksemplar ${copy.qrCode} ${statusMsg}`,
            });
          }
        }
        if (unavailableDetails.length > 0) {
          const firstMsg = unavailableDetails[0]?.message ?? ERROR_CODES.COPY_NOT_AVAILABLE.message;
          throw new AppError('COPY_NOT_AVAILABLE', firstMsg, unavailableDetails);
        }

        // Cek tidak ada 2 eksemplar dari judul buku yang sama dalam request ini
        const orderedCopies = input.bookCopyIds
          .map((id) => copyById.get(id))
          .filter((c): c is NonNullable<typeof c> => c !== undefined);

        const requestedBookIds = orderedCopies.map((c) => c.bookId);
        if (new Set(requestedBookIds).size !== requestedBookIds.length) {
          throw new AppError(
            'DUPLICATE_TITLE_LOAN',
            'Tidak dapat meminjam lebih dari satu eksemplar dari judul buku yang sama sekaligus',
          );
        }

        // Cek member tidak sedang meminjam judul buku yang sama
        const existingSameTitleLoans = await tx.loan.findMany({
          where: {
            memberId: input.memberId,
            status: 'BORROWED',
            bookCopy: {
              bookId: { in: requestedBookIds },
            },
          },
          select: {
            bookCopy: {
              select: {
                book: { select: { id: true, title: true } },
              },
            },
          },
        });
        if (existingSameTitleLoans.length > 0) {
          const dupTitle = existingSameTitleLoans[0]?.bookCopy.book.title ?? 'buku ini';
          throw new AppError('DUPLICATE_TITLE_LOAN', `Member sudah meminjam judul "${dupTitle}"`);
        }

        // 5. Update status eksemplar secara atomik (anti double-borrow)
        const updatedCopies = await tx.bookCopy.updateMany({
          where: {
            id: { in: input.bookCopyIds },
            status: 'AVAILABLE',
          },
          data: { status: 'BORROWED' },
        });
        if (updatedCopies.count !== input.bookCopyIds.length) {
          throw new AppError('COPY_NOT_AVAILABLE');
        }

        // 6. Hitung jatuh tempo berbasis hari operasional
        const dueDateStr = addOperationalDays(today, settings.loanDurationDays, calendar);
        const dueDateUtc = dateStringToUtcDate(dueDateStr);

        // 7. Bangkitkan nomor loanCode berurutan atomik
        const loanCodes = await nextDocumentNumbers(tx, 'LN', today, orderedCopies.length);

        // 8. Simpan pinjaman secara batch lalu ambil hasilnya dalam 1 query
        await tx.loan.createMany({
          data: orderedCopies.map((copy, idx) => {
            const code = loanCodes[idx];
            if (!code) {
              throw new AppError('INTERNAL_ERROR', 'Gagal mengalokasikan nomor peminjaman');
            }
            return {
              loanCode: code,
              memberId: input.memberId,
              bookCopyId: copy.id,
              borrowedAt: currentNow,
              dueDate: dueDateUtc,
              status: 'BORROWED',
              borrowedByStaffId: actor.id,
            };
          }),
        });

        const loans = await tx.loan.findMany({
          where: { loanCode: { in: loanCodes } },
          include: loanListInclude,
          orderBy: { loanCode: 'asc' },
        });

        const titles = orderedCopies.map((c) => c.book.title);
        const loanIds = loans.map((l) => l.id);

        await notify(tx, {
          userId: input.memberId,
          type: 'LOAN_CREATED',
          title: 'Peminjaman berhasil',
          message: `Anda meminjam ${titles.join(', ')}. Batas pengembalian: ${formatDateId(dueDateStr)}.`,
          metadata: {
            loanIds,
            bookIds: requestedBookIds,
            dueDate: dueDateStr,
          },
        });

        await recordAudit(tx, {
          actorId: actor.id,
          action: 'LOAN_BORROW',
          entityType: 'Loan',
          entityId: loans[0]?.id ?? null,
          metadata: {
            memberId: input.memberId,
            loanIds,
            loanCodes,
            bookCopyIds: input.bookCopyIds,
            dueDate: dueDateStr,
          },
          ip,
        });

        return loans;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10_000,
      },
    );

    const mapCtx = { today, calendar, maxRenewals: settings.maxRenewals };
    return createdRows.map((row) => toLoanDto(row, mapCtx));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('COPY_NOT_AVAILABLE');
    }
    throw err;
  }
}

export async function getReturnPreview(copyQrCode: string): Promise<ReturnPreviewDto> {
  const today = todayLocal();

  const [copy, settings, calendar] = await Promise.all([
    prisma.bookCopy.findUnique({
      where: { qrCode: copyQrCode },
      select: { id: true },
    }),
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  if (!copy) {
    throw new AppError('QR_NOT_FOUND');
  }

  const activeLoan = await prisma.loan.findFirst({
    where: {
      bookCopyId: copy.id,
      status: 'BORROWED',
    },
    include: loanListInclude,
  });

  if (!activeLoan) {
    throw new AppError('NO_ACTIVE_LOAN');
  }

  const dueDateStr = utcDateToDateString(activeLoan.dueDate);
  const overdueDays = countOverdueOperationalDays(dueDateStr, today, calendar);
  const lateFineAmount = calculateLateFine(overdueDays, settings.lateFinePerDay);

  const otherUnpaidAgg = await prisma.fine.aggregate({
    where: {
      memberId: activeLoan.memberId,
      status: 'UNPAID',
    },
    _sum: { amount: true },
  });

  const loanDto = toLoanDto(activeLoan, {
    today,
    calendar,
    maxRenewals: settings.maxRenewals,
  });

  return {
    loan: loanDto,
    overdueDays,
    lateFinePerDay: settings.lateFinePerDay,
    lateFineAmount,
    damagedFineDefault: settings.damagedFineDefault,
    lostFineDefault: settings.lostFineDefault,
    memberOtherUnpaidFinesTotal: otherUnpaidAgg._sum.amount ?? 0,
  };
}

export async function returnLoan(
  actor: AuthRequestUser,
  loanId: string,
  input: ReturnInput,
  ip: string | null,
): Promise<ReturnResultDto> {
  const today = todayLocal();
  const currentNow = now();
  const [settings, calendar] = await Promise.all([
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const result = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.loan.findUnique({
        where: { id: loanId },
        select: {
          id: true,
          loanCode: true,
          status: true,
          dueDate: true,
          memberId: true,
          bookCopyId: true,
          bookCopy: {
            select: {
              book: { select: { title: true } },
            },
          },
        },
      });

      if (!existing) {
        throw new AppError('NOT_FOUND', 'Data peminjaman tidak ditemukan');
      }

      // 1. Update status loan secara atomik (anti double-return)
      const updatedLoan = await tx.loan.updateMany({
        where: { id: loanId, status: 'BORROWED' },
        data: {
          status: 'RETURNED',
          returnedAt: currentNow,
          returnCondition: input.condition,
          returnNotes: input.notes ?? null,
          returnedByStaffId: actor.id,
        },
      });

      if (updatedLoan.count === 0) {
        throw new AppError('LOAN_ALREADY_RETURNED');
      }

      // 2. Hitung ulang denda di server (jangan pernah percaya angka klien)
      const dueDateStr = utcDateToDateString(existing.dueDate);
      const overdueDays = countOverdueOperationalDays(dueDateStr, today, calendar);
      const calculated = calculateReturnFines({
        overdueDays,
        lateFinePerDay: settings.lateFinePerDay,
        condition: input.condition,
        ...(input.extraFineAmount !== undefined ? { extraFineAmount: input.extraFineAmount } : {}),
        defaults: {
          damaged: settings.damagedFineDefault,
          lost: settings.lostFineDefault,
        },
      });

      // 3. Perbarui status eksemplar sesuai kondisi pengembalian
      const nextCopyStatus = RETURN_CONDITION_TO_COPY_STATUS[input.condition];
      await tx.bookCopy.update({
        where: { id: existing.bookCopyId },
        data: {
          status: nextCopyStatus,
          ...(input.notes !== undefined ? { conditionNotes: input.notes } : {}),
        },
      });

      // 4. Buat record denda bila total > 0
      const paidNow = input.payFinesNow && calculated.total > 0;
      let receiptNumber: string | null = null;
      let createdFines: ReturnType<typeof toFineDto>[] = [];

      if (calculated.lines.length > 0) {
        const receiptNumbers = paidNow
          ? await nextDocumentNumbers(tx, 'RC', today, calculated.lines.length)
          : [];
        receiptNumber = receiptNumbers[0] ?? null;

        await tx.fine.createMany({
          data: calculated.lines.map((line, idx) => ({
            loanId: existing.id,
            memberId: existing.memberId,
            type: line.type,
            overdueDays: line.overdueDays,
            amount: line.amount,
            status: paidNow ? 'PAID' : 'UNPAID',
            notes: input.notes ?? null,
            receiptNumber: paidNow ? (receiptNumbers[idx] ?? null) : null,
            paidAt: paidNow ? currentNow : null,
            paidByStaffId: paidNow ? actor.id : null,
          })),
        });

        const fineRows = await tx.fine.findMany({
          where: { loanId: existing.id },
          include: fineListInclude,
          orderBy: { createdAt: 'asc' },
        });
        createdFines = fineRows.map(toFineDto);
      }

      // 5. Kirim notifikasi batch & catat audit
      const bookTitle = existing.bookCopy.book.title;
      const notifications: CreateNotificationInput[] = [
        {
          userId: existing.memberId,
          type: 'LOAN_RETURNED',
          title: 'Pengembalian berhasil',
          message: `Buku "${bookTitle}" (${existing.loanCode}) telah dikembalikan.`,
          metadata: {
            loanId: existing.id,
            condition: input.condition,
          },
        },
      ];

      if (calculated.total > 0) {
        notifications.push({
          userId: existing.memberId,
          type: paidNow ? 'FINE_PAID' : 'FINE_ISSUED',
          title: paidNow ? 'Denda dilunasi' : 'Denda diterbitkan',
          message: paidNow
            ? `Denda ${formatRupiah(calculated.total)} telah dilunasi saat pengembalian "${bookTitle}".`
            : `Kamu memiliki denda ${formatRupiah(calculated.total)} untuk pengembalian "${bookTitle}".`,
          metadata: {
            loanId: existing.id,
            totalFineAmount: calculated.total,
            paidNow,
            receiptNumber,
          },
        });
      }

      await notifyMany(tx, notifications);

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'LOAN_RETURN',
        entityType: 'Loan',
        entityId: existing.id,
        metadata: {
          loanCode: existing.loanCode,
          condition: input.condition,
          overdueDays,
          totalFineAmount: calculated.total,
          paidNow,
          receiptNumber,
        },
        ip,
      });

      const refreshedLoan = await tx.loan.findUniqueOrThrow({
        where: { id: existing.id },
        include: loanListInclude,
      });

      return {
        loan: toLoanDto(refreshedLoan, {
          today,
          calendar,
          maxRenewals: settings.maxRenewals,
        }),
        finesCreated: createdFines,
        calculatedLines: calculated.lines,
        totalFineAmount: calculated.total,
        paidNow,
        receiptNumber,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10_000,
    },
  );

  return result;
}

export async function renewLoan(
  actor: AuthRequestUser,
  loanId: string,
  ip: string | null,
): Promise<LoanDto> {
  const today = todayLocal();
  const [settings, calendar] = await Promise.all([
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const refreshed = await prisma.$transaction(
    async (tx) => {
      const loan = await tx.loan.findUnique({
        where: { id: loanId },
        include: loanListInclude,
      });

      // MEMBER bukan pemilik → 404 (hindari enumerasi)
      if (!loan || (actor.role === 'MEMBER' && loan.memberId !== actor.id)) {
        throw new AppError('NOT_FOUND', 'Data peminjaman tidak ditemukan');
      }

      // Kunci baris member
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users" WHERE "id" = ${loan.memberId}::uuid FOR UPDATE
      `;

      const todayUtc = dateStringToUtcDate(today);
      const [member, unpaidFinesAgg, otherOverdueCount] = await Promise.all([
        tx.user.findUnique({
          where: { id: loan.memberId },
          select: { id: true, status: true },
        }),
        tx.fine.aggregate({
          where: { memberId: loan.memberId, status: 'UNPAID' },
          _sum: { amount: true },
        }),
        tx.loan.count({
          where: {
            memberId: loan.memberId,
            status: 'BORROWED',
            id: { not: loan.id },
            dueDate: { lt: todayUtc },
          },
        }),
      ]);

      if (!member) {
        throw new AppError('NOT_FOUND', 'Member tidak ditemukan');
      }

      const oldDueDateStr = utcDateToDateString(loan.dueDate);
      const unpaidFinesTotal = unpaidFinesAgg._sum.amount ?? 0;

      // Validasi 6 aturan perpanjangan berurutan sesuai PRD §4.5
      const rules: readonly RenewRule[] = [
        {
          code: 'LOAN_ALREADY_RETURNED',
          isBlocked: loan.status !== 'BORROWED',
          message: ERROR_CODES.LOAN_ALREADY_RETURNED.message,
        },
        {
          code: 'MEMBER_SUSPENDED',
          isBlocked: member.status === 'SUSPENDED',
          message: ERROR_CODES.MEMBER_SUSPENDED.message,
        },
        {
          code: 'LOAN_OVERDUE_CANNOT_RENEW',
          isBlocked: compareDateStrings(today, oldDueDateStr) > 0,
          message: ERROR_CODES.LOAN_OVERDUE_CANNOT_RENEW.message,
        },
        {
          code: 'RENEWAL_LIMIT_REACHED',
          isBlocked: loan.renewalCount >= settings.maxRenewals,
          message: ERROR_CODES.RENEWAL_LIMIT_REACHED.message,
        },
        {
          code: 'MEMBER_HAS_UNPAID_FINES',
          isBlocked: unpaidFinesTotal > 0,
          message: `Member memiliki tunggakan denda ${formatRupiah(unpaidFinesTotal)} yang belum dilunasi`,
        },
        {
          code: 'MEMBER_HAS_OVERDUE_LOANS',
          isBlocked: otherOverdueCount > 0,
          message: ERROR_CODES.MEMBER_HAS_OVERDUE_LOANS.message,
        },
      ];

      const failed = rules.find((rule) => rule.isBlocked);
      if (failed) {
        throw new AppError(failed.code, failed.message);
      }

      const newDueDateStr = addOperationalDays(
        oldDueDateStr,
        settings.renewalDurationDays,
        calendar,
      );
      const newDueDateUtc = dateStringToUtcDate(newDueDateStr);

      // Optimistic lock berbasis renewalCount
      const updated = await tx.loan.updateMany({
        where: {
          id: loan.id,
          status: 'BORROWED',
          renewalCount: loan.renewalCount,
        },
        data: {
          dueDate: newDueDateUtc,
          renewalCount: loan.renewalCount + 1,
        },
      });

      if (updated.count === 0) {
        throw new AppError('RENEWAL_CONFLICT');
      }

      await tx.loanRenewal.create({
        data: {
          loanId: loan.id,
          previousDueDate: loan.dueDate,
          newDueDate: newDueDateUtc,
          renewedByUserId: actor.id,
        },
      });

      await notify(tx, {
        userId: loan.memberId,
        type: 'LOAN_RENEWED',
        title: 'Perpanjangan berhasil',
        message: `Peminjaman "${loan.bookCopy.book.title}" diperpanjang hingga ${formatDateId(newDueDateStr)}.`,
        metadata: {
          loanId: loan.id,
          previousDueDate: oldDueDateStr,
          newDueDate: newDueDateStr,
        },
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'LOAN_RENEW',
        entityType: 'Loan',
        entityId: loan.id,
        metadata: {
          loanCode: loan.loanCode,
          previousDueDate: oldDueDateStr,
          newDueDate: newDueDateStr,
          renewalCount: loan.renewalCount + 1,
        },
        ip,
      });

      return tx.loan.findUniqueOrThrow({
        where: { id: loan.id },
        include: loanListInclude,
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10_000,
    },
  );

  return toLoanDto(refreshed, {
    today,
    calendar,
    maxRenewals: settings.maxRenewals,
  });
}

export async function listLoans(
  actor: AuthRequestUser,
  query: ListLoansQuery,
): Promise<{ items: LoanDto[]; meta: PaginatedMeta }> {
  const today = todayLocal();
  const todayUtc = dateStringToUtcDate(today);
  const { skip, take } = toSkipTake(query.page, query.limit);

  const effectiveMemberId = actor.role === 'MEMBER' ? actor.id : query.memberId;

  const borrowedAtFilter: Prisma.DateTimeFilter = {};
  if (query.from) {
    borrowedAtFilter.gte = new Date(`${query.from}T00:00:00.000+07:00`);
  }
  if (query.to) {
    borrowedAtFilter.lte = new Date(`${query.to}T23:59:59.999+07:00`);
  }

  const search = query.search?.trim();
  const searchConditions: Prisma.LoanWhereInput[] = [];
  if (search && search.length > 0) {
    searchConditions.push(
      { loanCode: { contains: search, mode: 'insensitive' } },
      { member: { name: { contains: search, mode: 'insensitive' } } },
      { bookCopy: { book: { title: { contains: search, mode: 'insensitive' } } } },
    );

    if (isValidQrCode(search)) {
      searchConditions.push(
        { bookCopy: { qrCode: { equals: search } } },
        { member: { memberQrCode: { equals: search } } },
      );
    }
  }

  const andClauses: Prisma.LoanWhereInput[] = [];
  if (effectiveMemberId) {
    andClauses.push({ memberId: effectiveMemberId });
  }
  if (query.status) {
    andClauses.push({ status: query.status });
  }
  if (query.overdue === true) {
    andClauses.push({ status: 'BORROWED', dueDate: { lt: todayUtc } });
  } else if (query.overdue === false) {
    andClauses.push({
      OR: [{ status: 'RETURNED' }, { dueDate: { gte: todayUtc } }],
    });
  }
  if (query.from || query.to) {
    andClauses.push({ borrowedAt: borrowedAtFilter });
  }
  if (searchConditions.length > 0) {
    andClauses.push({ OR: searchConditions });
  }

  const where: Prisma.LoanWhereInput = andClauses.length > 0 ? { AND: andClauses } : {};

  const [total, rows, settings, calendar] = await Promise.all([
    prisma.loan.count({ where }),
    prisma.loan.findMany({
      where,
      skip,
      take,
      orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
      include: loanListInclude,
    }),
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const mapCtx = { today, calendar, maxRenewals: settings.maxRenewals };

  return {
    items: rows.map((row) => toLoanDto(row, mapCtx)),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getLoanDetail(
  actor: AuthRequestUser,
  loanId: string,
): Promise<LoanDetailDto> {
  const today = todayLocal();

  const [loan, settings, calendar] = await Promise.all([
    prisma.loan.findUnique({
      where: { id: loanId },
      include: loanDetailInclude,
    }),
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  if (!loan || (actor.role === 'MEMBER' && loan.memberId !== actor.id)) {
    throw new AppError('NOT_FOUND', 'Data peminjaman tidak ditemukan');
  }

  return toLoanDetailDto(loan, {
    today,
    calendar,
    maxRenewals: settings.maxRenewals,
  });
}
