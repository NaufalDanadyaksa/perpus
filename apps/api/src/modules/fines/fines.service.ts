import {
  buildPaginationMeta,
  formatRupiah,
  toSkipTake,
  type FineDto,
  type FineReceiptDto,
  type ListFinesQuery,
  type PaginatedMeta,
  type WaiveFineInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { now, todayLocal } from '../../lib/clock.js';
import { nextDocumentNumbers } from '../../lib/document-number.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { recordAudit } from '../audit-logs/audit.service.js';
import { fineListInclude, toFineDto } from '../loans/loans.mapper.js';
import { notify } from '../notifications/notification.service.js';
import { getSettings } from '../settings/settings.service.js';

export interface ListFinesResult {
  items: FineDto[];
  summary: {
    unpaidTotal: number;
  };
  meta: PaginatedMeta;
}

export async function listFines(
  actor: AuthRequestUser,
  query: ListFinesQuery,
): Promise<ListFinesResult> {
  const { skip, take } = toSkipTake(query.page, query.limit);
  const effectiveMemberId = actor.role === 'MEMBER' ? actor.id : query.memberId;

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (query.from) {
    createdAtFilter.gte = new Date(`${query.from}T00:00:00.000+07:00`);
  }
  if (query.to) {
    createdAtFilter.lte = new Date(`${query.to}T23:59:59.999+07:00`);
  }

  const search = query.search?.trim();
  const baseWhere: Prisma.FineWhereInput = {
    ...(effectiveMemberId ? { memberId: effectiveMemberId } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.from || query.to ? { createdAt: createdAtFilter } : {}),
    ...(search
      ? {
          OR: [
            { receiptNumber: { contains: search, mode: 'insensitive' } },
            { loan: { loanCode: { contains: search, mode: 'insensitive' } } },
            { member: { name: { contains: search, mode: 'insensitive' } } },
            { loan: { bookCopy: { book: { title: { contains: search, mode: 'insensitive' } } } } },
          ],
        }
      : {}),
  };

  const listWhere: Prisma.FineWhereInput = {
    ...baseWhere,
    ...(query.status ? { status: query.status } : {}),
  };

  const unpaidSummaryWhere: Prisma.FineWhereInput = {
    ...baseWhere,
    status: 'UNPAID',
  };

  const [total, rows, unpaidAgg] = await Promise.all([
    prisma.fine.count({ where: listWhere }),
    prisma.fine.findMany({
      where: listWhere,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: fineListInclude,
    }),
    prisma.fine.aggregate({
      where: unpaidSummaryWhere,
      _sum: { amount: true },
    }),
  ]);

  return {
    items: rows.map(toFineDto),
    summary: {
      unpaidTotal: unpaidAgg._sum.amount ?? 0,
    },
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function payFine(
  actor: AuthRequestUser,
  fineId: string,
  ip: string | null,
): Promise<FineDto> {
  const today = todayLocal();
  const currentNow = now();

  const updatedRow = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.fine.findUnique({
        where: { id: fineId },
        select: {
          id: true,
          status: true,
          amount: true,
          memberId: true,
          type: true,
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
        },
      });

      if (!existing) {
        throw new AppError('NOT_FOUND', 'Data denda tidak ditemukan');
      }
      if (existing.status !== 'UNPAID') {
        throw new AppError('FINE_NOT_UNPAID');
      }

      const [receiptNumber] = await nextDocumentNumbers(tx, 'RC', today, 1);
      if (!receiptNumber) {
        throw new AppError('INTERNAL_ERROR', 'Gagal membuat nomor bukti pembayaran');
      }

      // Update atomik dengan guard status = UNPAID (anti bayar dobel paralel)
      const updated = await tx.fine.updateMany({
        where: { id: fineId, status: 'UNPAID' },
        data: {
          status: 'PAID',
          paidAt: currentNow,
          paidByStaffId: actor.id,
          receiptNumber,
        },
      });

      if (updated.count === 0) {
        throw new AppError('FINE_NOT_UNPAID');
      }

      await notify(tx, {
        userId: existing.memberId,
        type: 'FINE_PAID',
        title: 'Denda dilunasi',
        message: `Denda ${formatRupiah(existing.amount)} untuk "${existing.loan.bookCopy.book.title}" telah dilunasi (No. Bukti: ${receiptNumber}).`,
        metadata: {
          fineId: existing.id,
          amount: existing.amount,
          receiptNumber,
        },
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'FINE_PAY',
        entityType: 'Fine',
        entityId: existing.id,
        metadata: {
          loanCode: existing.loan.loanCode,
          amount: existing.amount,
          type: existing.type,
          receiptNumber,
        },
        ip,
      });

      return tx.fine.findUniqueOrThrow({
        where: { id: fineId },
        include: fineListInclude,
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10_000,
    },
  );

  return toFineDto(updatedRow);
}

export async function waiveFine(
  actor: AuthRequestUser,
  fineId: string,
  input: WaiveFineInput,
  ip: string | null,
): Promise<FineDto> {
  const currentNow = now();

  const updatedRow = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.fine.findUnique({
        where: { id: fineId },
        select: {
          id: true,
          status: true,
          amount: true,
          memberId: true,
          type: true,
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
        },
      });

      if (!existing) {
        throw new AppError('NOT_FOUND', 'Data denda tidak ditemukan');
      }
      if (existing.status !== 'UNPAID') {
        throw new AppError('FINE_NOT_UNPAID');
      }

      const updated = await tx.fine.updateMany({
        where: { id: fineId, status: 'UNPAID' },
        data: {
          status: 'WAIVED',
          waivedByAdminId: actor.id,
          waivedAt: currentNow,
          waiveReason: input.reason,
        },
      });

      if (updated.count === 0) {
        throw new AppError('FINE_NOT_UNPAID');
      }

      await notify(tx, {
        userId: existing.memberId,
        type: 'SYSTEM',
        title: 'Denda dibebaskan',
        message: `Denda ${formatRupiah(existing.amount)} untuk "${existing.loan.bookCopy.book.title}" telah dibebaskan oleh admin. Alasan: ${input.reason}`,
        metadata: {
          fineId: existing.id,
          amount: existing.amount,
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'FINE_WAIVE',
        entityType: 'Fine',
        entityId: existing.id,
        metadata: {
          loanCode: existing.loan.loanCode,
          amount: existing.amount,
          type: existing.type,
          reason: input.reason,
        },
        ip,
      });

      return tx.fine.findUniqueOrThrow({
        where: { id: fineId },
        include: fineListInclude,
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10_000,
    },
  );

  return toFineDto(updatedRow);
}

export async function getFineReceipt(
  actor: AuthRequestUser,
  fineId: string,
): Promise<FineReceiptDto> {
  const [fine, settings] = await Promise.all([
    prisma.fine.findUnique({
      where: { id: fineId },
      include: {
        ...fineListInclude,
        member: {
          select: {
            name: true,
            memberQrCode: true,
          },
        },
        paidByStaff: {
          select: {
            name: true,
          },
        },
      },
    }),
    getSettings(prisma),
  ]);

  if (!fine || (actor.role === 'MEMBER' && fine.memberId !== actor.id)) {
    throw new AppError('NOT_FOUND', 'Data denda tidak ditemukan');
  }

  if (fine.status !== 'PAID' || !fine.receiptNumber || !fine.paidAt) {
    throw new AppError('FINE_NOT_PAID');
  }

  return {
    receiptNumber: fine.receiptNumber,
    paidAt: fine.paidAt.toISOString(),
    memberName: fine.member.name,
    memberQrCode: fine.member.memberQrCode,
    staffName: fine.paidByStaff?.name ?? null,
    libraryName: settings.libraryName,
    libraryAddress: settings.libraryAddress,
    fine: toFineDto(fine),
  };
}
