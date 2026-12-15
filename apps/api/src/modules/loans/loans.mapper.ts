import {
  compareDateStrings,
  countOverdueOperationalDays,
  diffCalendarDays,
  utcDateToDateString,
  type DateString,
  type FineDto,
  type LoanDetailDto,
  type LoanDto,
  type LoanRenewalDto,
  type OperatingCalendar,
} from '@perpus/shared';
import type { Prisma } from '../../generated/prisma/client.js';

export const loanListInclude = {
  member: {
    select: {
      id: true,
      name: true,
      memberQrCode: true,
    },
  },
  bookCopy: {
    select: {
      id: true,
      qrCode: true,
      book: {
        select: {
          id: true,
          title: true,
          author: true,
          coverUrl: true,
        },
      },
    },
  },
} satisfies Prisma.LoanInclude;

export type LoanListRow = Prisma.LoanGetPayload<{
  include: typeof loanListInclude;
}>;

export const fineListInclude = {
  loan: {
    select: {
      loanCode: true,
      bookCopy: {
        select: {
          book: {
            select: {
              title: true,
            },
          },
        },
      },
    },
  },
  member: {
    select: {
      name: true,
    },
  },
} satisfies Prisma.FineInclude;

export type FineListRow = Prisma.FineGetPayload<{
  include: typeof fineListInclude;
}>;

export const loanDetailInclude = {
  ...loanListInclude,
  borrowedByStaff: {
    select: { name: true },
  },
  returnedByStaff: {
    select: { name: true },
  },
  renewals: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      renewedByUser: {
        select: { name: true },
      },
    },
  },
  fines: {
    orderBy: { createdAt: 'asc' as const },
    include: fineListInclude,
  },
} satisfies Prisma.LoanInclude;

export type LoanDetailRow = Prisma.LoanGetPayload<{
  include: typeof loanDetailInclude;
}>;

export interface LoanMappingContext {
  today: DateString;
  calendar: OperatingCalendar;
  maxRenewals: number;
}

export function toLoanDto(row: LoanListRow, ctx: LoanMappingContext): LoanDto {
  const dueDate = utcDateToDateString(row.dueDate);
  const isBorrowed = row.status === 'BORROWED';
  const isOverdue = isBorrowed && compareDateStrings(ctx.today, dueDate) > 0;
  const daysUntilDue = isBorrowed ? diffCalendarDays(ctx.today, dueDate) : 0;
  const overdueDays = isOverdue ? countOverdueOperationalDays(dueDate, ctx.today, ctx.calendar) : 0;

  return {
    id: row.id,
    loanCode: row.loanCode,
    memberId: row.memberId,
    memberName: row.member.name,
    memberQrCode: row.member.memberQrCode,
    bookCopyId: row.bookCopyId,
    copyQrCode: row.bookCopy.qrCode,
    bookId: row.bookCopy.book.id,
    bookTitle: row.bookCopy.book.title,
    bookAuthor: row.bookCopy.book.author,
    bookCoverUrl: row.bookCopy.book.coverUrl,
    status: row.status,
    borrowedAt: row.borrowedAt.toISOString(),
    dueDate,
    returnedAt: row.returnedAt ? row.returnedAt.toISOString() : null,
    returnCondition: row.returnCondition,
    renewalCount: row.renewalCount,
    maxRenewals: ctx.maxRenewals,
    isOverdue,
    daysUntilDue,
    overdueDays,
  };
}

export function toFineDto(row: FineListRow): FineDto {
  return {
    id: row.id,
    loanId: row.loanId,
    loanCode: row.loan.loanCode,
    memberId: row.memberId,
    memberName: row.member.name,
    bookTitle: row.loan.bookCopy.book.title,
    type: row.type,
    amount: row.amount,
    overdueDays: row.overdueDays,
    status: row.status,
    receiptNumber: row.receiptNumber,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    waivedReason: row.waiveReason,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toLoanDetailDto(row: LoanDetailRow, ctx: LoanMappingContext): LoanDetailDto {
  const base = toLoanDto(row, ctx);

  const renewals: LoanRenewalDto[] = row.renewals.map((renewal) => ({
    id: renewal.id,
    loanId: renewal.loanId,
    previousDueDate: utcDateToDateString(renewal.previousDueDate),
    newDueDate: utcDateToDateString(renewal.newDueDate),
    renewedByName: renewal.renewedByUser.name,
    renewedAt: renewal.createdAt.toISOString(),
  }));

  return {
    ...base,
    notes: row.returnNotes,
    borrowedByStaffName: row.borrowedByStaff.name,
    returnedByStaffName: row.returnedByStaff?.name ?? null,
    renewals,
    fines: row.fines.map(toFineDto),
  };
}
