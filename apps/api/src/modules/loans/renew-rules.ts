import {
  compareDateStrings,
  ERROR_CODES,
  formatRupiah,
  type DateString,
  type ErrorCode,
  type LoanStatus,
  type UserStatus,
} from '@perpus/shared';

export interface RenewRule {
  code: ErrorCode;
  isBlocked: boolean;
  message: string;
}

export interface RenewEligibilityInput {
  loanStatus: LoanStatus;
  memberStatus: UserStatus;
  today: DateString;
  dueDate: DateString;
  renewalCount: number;
  maxRenewals: number;
  unpaidFinesTotal: number;
  otherOverdueLoansCount: number;
}

export interface RenewBlockReason {
  code: ErrorCode;
  message: string;
}

export interface RenewEligibilityResult {
  canRenew: boolean;
  firstBlockReason: RenewBlockReason | null;
  blockReasons: RenewBlockReason[];
}

export function evaluateRenewRules(input: RenewEligibilityInput): RenewEligibilityResult {
  // Validasi 6 aturan perpanjangan berurutan sesuai PRD §4.5
  const rules: readonly RenewRule[] = [
    {
      code: 'LOAN_ALREADY_RETURNED',
      isBlocked: input.loanStatus !== 'BORROWED',
      message: ERROR_CODES.LOAN_ALREADY_RETURNED.message,
    },
    {
      code: 'MEMBER_SUSPENDED',
      isBlocked: input.memberStatus === 'SUSPENDED',
      message: ERROR_CODES.MEMBER_SUSPENDED.message,
    },
    {
      code: 'LOAN_OVERDUE_CANNOT_RENEW',
      isBlocked: compareDateStrings(input.today, input.dueDate) > 0,
      message: ERROR_CODES.LOAN_OVERDUE_CANNOT_RENEW.message,
    },
    {
      code: 'RENEWAL_LIMIT_REACHED',
      isBlocked: input.renewalCount >= input.maxRenewals,
      message: ERROR_CODES.RENEWAL_LIMIT_REACHED.message,
    },
    {
      code: 'MEMBER_HAS_UNPAID_FINES',
      isBlocked: input.unpaidFinesTotal > 0,
      message: `Member memiliki tunggakan denda ${formatRupiah(input.unpaidFinesTotal)} yang belum dilunasi`,
    },
    {
      code: 'MEMBER_HAS_OVERDUE_LOANS',
      isBlocked: input.otherOverdueLoansCount > 0,
      message: ERROR_CODES.MEMBER_HAS_OVERDUE_LOANS.message,
    },
  ];

  const blockReasons: RenewBlockReason[] = rules
    .filter((rule) => rule.isBlocked)
    .map((rule) => ({ code: rule.code, message: rule.message }));

  return {
    canRenew: blockReasons.length === 0,
    firstBlockReason: blockReasons[0] ?? null,
    blockReasons,
  };
}
