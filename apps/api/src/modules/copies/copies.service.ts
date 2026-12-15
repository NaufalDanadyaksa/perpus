import {
  buildPaginationMeta,
  dateStringToUtcDate,
  isValidQrCode,
  toSkipTake,
  utcDateToDateString,
  type AddCopiesInput,
  type CopyDto,
  type ListCopiesQuery,
  type PaginatedMeta,
  type PrintLabelDto,
  type UpdateCopyInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { recordAudit } from '../audit-logs/audit.service.js';
import { generateUniqueQrCodes } from '../qr/qr-code.service.js';
import { getSettings } from '../settings/settings.service.js';

const copyWithActiveLoanInclude = {
  loans: {
    where: { status: 'BORROWED' as const },
    take: 1,
    select: {
      id: true,
      loanCode: true,
      dueDate: true,
      member: {
        select: {
          id: true,
          name: true,
          memberQrCode: true,
        },
      },
    },
  },
} satisfies Prisma.BookCopyInclude;

type CopyWithActiveLoanRow = Prisma.BookCopyGetPayload<{
  include: typeof copyWithActiveLoanInclude;
}>;

function toCopyDto(row: CopyWithActiveLoanRow): CopyDto {
  const activeLoanRow = row.loans[0];
  return {
    id: row.id,
    bookId: row.bookId,
    qrCode: row.qrCode,
    status: row.status,
    acquiredAt: utcDateToDateString(row.acquiredAt),
    conditionNotes: row.conditionNotes,
    createdAt: row.createdAt.toISOString(),
    activeLoan: activeLoanRow
      ? {
          loanId: activeLoanRow.id,
          loanCode: activeLoanRow.loanCode,
          memberId: activeLoanRow.member.id,
          memberName: activeLoanRow.member.name,
          memberQrCode: activeLoanRow.member.memberQrCode,
          dueDate: utcDateToDateString(activeLoanRow.dueDate),
        }
      : null,
  };
}

export async function listCopiesByBook(
  bookId: string,
  query: ListCopiesQuery,
): Promise<{ items: CopyDto[]; meta: PaginatedMeta }> {
  const bookExists = await prisma.book.count({ where: { id: bookId } });
  if (bookExists === 0) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const { skip, take } = toSkipTake(query.page, query.limit);
  const search = query.search?.trim();

  const searchConditions: Prisma.BookCopyWhereInput[] = [];
  if (search && search.length > 0) {
    searchConditions.push({
      conditionNotes: { contains: search, mode: 'insensitive' },
    });
    if (isValidQrCode(search)) {
      searchConditions.push({ qrCode: { equals: search } });
    }
  }

  const where: Prisma.BookCopyWhereInput = {
    bookId,
    ...(query.status ? { status: query.status } : {}),
    ...(searchConditions.length > 0 ? { OR: searchConditions } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.bookCopy.count({ where }),
    prisma.bookCopy.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: copyWithActiveLoanInclude,
    }),
  ]);

  return {
    items: rows.map(toCopyDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function addCopies(
  actorId: string,
  bookId: string,
  input: AddCopiesInput,
  ip: string | null,
): Promise<CopyDto[]> {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: { id: true, title: true },
  });
  if (!book) {
    throw new AppError('NOT_FOUND', 'Buku tidak ditemukan');
  }

  const acquiredAtDate = input.acquiredAt ? dateStringToUtcDate(input.acquiredAt) : undefined;

  const createdRows = await prisma.$transaction(async (tx) => {
    const qrCodes = await generateUniqueQrCodes(tx, input.quantity);

    await tx.bookCopy.createMany({
      data: qrCodes.map((qrCode) => ({
        bookId,
        qrCode,
        status: 'AVAILABLE',
        conditionNotes: input.conditionNotes ?? null,
        ...(acquiredAtDate ? { acquiredAt: acquiredAtDate } : {}),
      })),
    });

    const rows = await tx.bookCopy.findMany({
      where: { qrCode: { in: qrCodes } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: copyWithActiveLoanInclude,
    });

    await recordAudit(tx, {
      actorId,
      action: 'COPY_CREATE',
      entityType: 'BookCopy',
      entityId: bookId,
      metadata: {
        bookTitle: book.title,
        quantity: input.quantity,
        qrCodes,
      },
      ip,
    });

    return rows;
  });

  return createdRows.map(toCopyDto);
}

export async function updateCopy(
  actorId: string,
  copyId: string,
  input: UpdateCopyInput,
  ip: string | null,
): Promise<CopyDto> {
  const existing = await prisma.bookCopy.findUnique({
    where: { id: copyId },
    select: { id: true, qrCode: true, status: true },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Eksemplar buku tidak ditemukan');
  }

  if (existing.status === 'BORROWED') {
    throw new AppError('COPY_IS_BORROWED');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.bookCopy.update({
      where: { id: copyId },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.conditionNotes !== undefined ? { conditionNotes: input.conditionNotes } : {}),
        ...(typeof input.acquiredAt === 'string'
          ? { acquiredAt: dateStringToUtcDate(input.acquiredAt) }
          : {}),
      },
      include: copyWithActiveLoanInclude,
    });

    await recordAudit(tx, {
      actorId,
      action: 'COPY_UPDATE',
      entityType: 'BookCopy',
      entityId: copyId,
      metadata: {
        qrCode: existing.qrCode,
        previousStatus: existing.status,
        changedFields: Object.keys(input),
      },
      ip,
    });

    return row;
  });

  return toCopyDto(updated);
}

export async function deleteCopy(
  actorId: string,
  copyId: string,
  ip: string | null,
): Promise<void> {
  const existing = await prisma.bookCopy.findUnique({
    where: { id: copyId },
    select: { id: true, qrCode: true, status: true, bookId: true },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Eksemplar buku tidak ditemukan');
  }

  if (existing.status === 'BORROWED') {
    throw new AppError('COPY_HAS_ACTIVE_LOAN');
  }

  const [activeLoans, totalLoans] = await Promise.all([
    prisma.loan.count({ where: { bookCopyId: copyId, status: 'BORROWED' } }),
    prisma.loan.count({ where: { bookCopyId: copyId } }),
  ]);

  if (activeLoans > 0) {
    throw new AppError('COPY_HAS_ACTIVE_LOAN');
  }
  if (totalLoans > 0) {
    throw new AppError('COPY_HAS_LOAN_HISTORY');
  }

  await prisma.$transaction(async (tx) => {
    await tx.bookCopy.delete({ where: { id: copyId } });

    await recordAudit(tx, {
      actorId,
      action: 'COPY_DELETE',
      entityType: 'BookCopy',
      entityId: copyId,
      metadata: { qrCode: existing.qrCode, bookId: existing.bookId },
      ip,
    });
  });
}

export interface PrintLabelsResult {
  libraryName: string;
  labels: PrintLabelDto[];
}

export async function printLabels(copyIds: string[]): Promise<PrintLabelsResult> {
  const [rows, settings] = await Promise.all([
    prisma.bookCopy.findMany({
      where: { id: { in: copyIds } },
      select: {
        id: true,
        qrCode: true,
        book: {
          select: {
            title: true,
            author: true,
            rack: {
              select: {
                code: true,
              },
            },
          },
        },
      },
    }),
    getSettings(prisma),
  ]);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const missingIds = copyIds.filter((id) => !byId.has(id));
  if (missingIds.length > 0) {
    throw new AppError(
      'NOT_FOUND',
      'Sebagian eksemplar yang dipilih tidak ditemukan',
      missingIds.map((copyId) => ({ copyId, message: 'Eksemplar tidak ditemukan' })),
    );
  }

  const labels: PrintLabelDto[] = [];
  for (const id of copyIds) {
    const row = byId.get(id);
    if (row) {
      labels.push({
        copyId: row.id,
        qrCode: row.qrCode,
        bookTitle: row.book.title,
        bookAuthor: row.book.author,
        rackCode: row.book.rack?.code ?? null,
        libraryName: settings.libraryName,
      });
    }
  }

  return {
    libraryName: settings.libraryName,
    labels,
  };
}
