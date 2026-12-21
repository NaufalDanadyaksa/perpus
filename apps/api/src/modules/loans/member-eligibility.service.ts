import {
  addOperationalDays,
  dateStringToUtcDate,
  ERROR_CODES,
  formatRupiah,
  type DateString,
  type EligibilityBlockReason,
  type ErrorCode,
  type MemberEligibilityDto,
  type OperatingCalendar,
  type Role,
  type SystemSettingsDto,
  type UserStatus,
} from '@perpus/shared';
import { AppError } from '../../lib/app-error.js';
import type { Db } from '../../lib/db-types.js';

export interface EligibilityContext {
  today: DateString;
  settings: SystemSettingsDto;
  calendar: OperatingCalendar;
}

export interface EvaluatedMemberUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  memberQrCode: string | null;
  phone: string | null;
  avatarUrl: string | null;
  suspendedReason: string | null;
}

export interface MemberEligibilityEvaluation {
  user: EvaluatedMemberUser;
  eligibility: MemberEligibilityDto;
  estimatedDueDate: DateString;
}

interface EligibilityRule {
  code: ErrorCode;
  isBlocked: boolean;
  message: string;
}

export async function evaluateMemberEligibility(
  db: Db,
  memberId: string,
  ctx: EligibilityContext,
): Promise<MemberEligibilityEvaluation> {
  const todayUtc = dateStringToUtcDate(ctx.today);

  const [user, activeLoansCount, unpaidFinesAgg, overdueLoansCount] = await Promise.all([
    db.user.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        memberQrCode: true,
        phone: true,
        avatarUrl: true,
        suspendedReason: true,
      },
    }),
    db.loan.count({
      where: {
        memberId,
        status: 'BORROWED',
      },
    }),
    db.fine.aggregate({
      where: {
        memberId,
        status: 'UNPAID',
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db.loan.count({
      where: {
        memberId,
        status: 'BORROWED',
        dueDate: { lt: todayUtc },
      },
    }),
  ]);

  if (!user) {
    throw new AppError('NOT_FOUND', 'Member tidak ditemukan');
  }

  const maxBooksPerMember = ctx.settings.maxBooksPerMember;
  const remainingQuota = Math.max(0, maxBooksPerMember - activeLoansCount);
  const unpaidFinesTotal = unpaidFinesAgg._sum.amount ?? 0;
  const unpaidFinesCount = unpaidFinesAgg._count._all;

  // Evaluasi aturan kelayakan secara berurutan sesuai PRD §4.3 langkah 4
  const rules: readonly EligibilityRule[] = [
    {
      code: 'NOT_A_MEMBER',
      isBlocked: user.role !== 'MEMBER',
      message: ERROR_CODES.NOT_A_MEMBER.message,
    },
    {
      code: 'MEMBER_SUSPENDED',
      isBlocked: user.status === 'SUSPENDED',
      message: ERROR_CODES.MEMBER_SUSPENDED.message,
    },
    {
      code: 'MEMBER_HAS_UNPAID_FINES',
      isBlocked: unpaidFinesTotal > 0,
      message: `Member memiliki tunggakan denda ${formatRupiah(unpaidFinesTotal)} yang belum dilunasi`,
    },
    {
      code: 'MEMBER_HAS_OVERDUE_LOANS',
      isBlocked: overdueLoansCount > 0,
      message: ERROR_CODES.MEMBER_HAS_OVERDUE_LOANS.message,
    },
    {
      code: 'BORROW_QUOTA_EXCEEDED',
      isBlocked: remainingQuota <= 0,
      message: ERROR_CODES.BORROW_QUOTA_EXCEEDED.message,
    },
  ];

  const blockReasons: EligibilityBlockReason[] = rules
    .filter((rule) => rule.isBlocked)
    .map((rule) => ({ code: rule.code, message: rule.message }));

  const canBorrow = blockReasons.length === 0;
  const estimatedDueDate = addOperationalDays(
    ctx.today,
    ctx.settings.loanDurationDays,
    ctx.calendar,
  );

  return {
    user,
    eligibility: {
      eligible: canBorrow,
      canBorrow,
      reasons: blockReasons.map((r) => r.message),
      blockReasons,
      activeLoansCount,
      maxBooksPerMember,
      remainingQuota,
      unpaidFinesCount,
      unpaidFinesTotal,
      overdueLoansCount,
      hasOverdueLoans: overdueLoansCount > 0,
    },
    estimatedDueDate,
  };
}

export function assertCanBorrow(eligibility: MemberEligibilityDto): void {
  const firstReason = eligibility.blockReasons[0];
  if (firstReason) {
    throw new AppError(firstReason.code, firstReason.message);
  }
}
