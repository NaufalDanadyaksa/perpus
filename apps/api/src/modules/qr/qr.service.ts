import type { QrLookupResult } from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../lib/app-error.js';
import { todayLocal } from '../../lib/clock.js';
import { loanListInclude, toLoanDto } from '../loans/loans.mapper.js';
import { evaluateMemberEligibility } from '../loans/member-eligibility.service.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getSettings } from '../settings/settings.service.js';

export async function lookupQrCode(code: string): Promise<QrLookupResult> {
  const today = todayLocal();

  // Pencarian case-sensitive lintas users.memberQrCode dan book_copies.qrCode secara paralel
  const [matchedUser, matchedCopy, settings, calendar] = await Promise.all([
    prisma.user.findUnique({
      where: { memberQrCode: code },
      select: { id: true },
    }),
    prisma.bookCopy.findUnique({
      where: { qrCode: code },
      include: {
        book: {
          select: {
            id: true,
            title: true,
            author: true,
            coverUrl: true,
            rack: { select: { code: true } },
          },
        },
        loans: {
          where: { status: 'BORROWED' },
          take: 1,
          include: loanListInclude,
        },
      },
    }),
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const loanCtx = {
    today,
    calendar,
    maxRenewals: settings.maxRenewals,
  };

  if (matchedUser) {
    const [evaluation, activeLoanRows] = await Promise.all([
      evaluateMemberEligibility(prisma, matchedUser.id, { today, settings, calendar }),
      prisma.loan.findMany({
        where: {
          memberId: matchedUser.id,
          status: 'BORROWED',
        },
        include: loanListInclude,
        orderBy: [{ dueDate: 'asc' }, { borrowedAt: 'asc' }],
      }),
    ]);

    return {
      type: 'MEMBER',
      member: {
        id: evaluation.user.id,
        name: evaluation.user.name,
        email: evaluation.user.email,
        status: evaluation.user.status,
        memberQrCode: evaluation.user.memberQrCode ?? code,
        phone: evaluation.user.phone,
        avatarUrl: evaluation.user.avatarUrl,
      },
      eligibility: evaluation.eligibility,
      activeLoans: activeLoanRows.map((row) => toLoanDto(row, loanCtx)),
      estimatedDueDate: evaluation.estimatedDueDate,
    };
  }

  if (matchedCopy) {
    const activeLoanRow = matchedCopy.loans[0];
    return {
      type: 'BOOK_COPY',
      copy: {
        id: matchedCopy.id,
        qrCode: matchedCopy.qrCode,
        status: matchedCopy.status,
        conditionNotes: matchedCopy.conditionNotes,
      },
      book: {
        id: matchedCopy.book.id,
        title: matchedCopy.book.title,
        author: matchedCopy.book.author,
        coverUrl: matchedCopy.book.coverUrl,
        rackCode: matchedCopy.book.rack?.code ?? null,
      },
      activeLoan: activeLoanRow ? toLoanDto(activeLoanRow, loanCtx) : null,
    };
  }

  throw new AppError('QR_NOT_FOUND');
}
