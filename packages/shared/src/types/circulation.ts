import type {
  CopyStatus,
  FineStatus,
  FineType,
  LoanStatus,
  ReturnCondition,
  UserStatus,
} from '../constants/enums.js';
import type { ErrorCode } from '../errors/error-codes.js';
import type { DateString } from '../utils/date.js';
import type { FineLine } from '../utils/fine.js';

export interface EligibilityBlockReason {
  code: ErrorCode;
  message: string;
}

export interface MemberEligibilityDto {
  eligible: boolean;
  canBorrow: boolean;
  reasons: string[];
  blockReasons: EligibilityBlockReason[];
  activeLoansCount: number;
  maxBooksPerMember: number;
  remainingQuota: number;
  unpaidFinesCount: number;
  unpaidFinesTotal: number;
  overdueLoansCount: number;
  hasOverdueLoans: boolean;
}

export interface QrMemberLookupDto {
  type: 'MEMBER';
  member: {
    id: string;
    name: string;
    email: string;
    status: UserStatus;
    memberQrCode: string;
    phone: string | null;
    avatarUrl: string | null;
  };
  eligibility: MemberEligibilityDto;
  activeLoans: LoanDto[];
  estimatedDueDate: DateString;
}

export interface QrBookCopyLookupDto {
  type: 'BOOK_COPY';
  copy: {
    id: string;
    qrCode: string;
    status: CopyStatus;
    conditionNotes: string | null;
  };
  book: {
    id: string;
    title: string;
    author: string;
    coverUrl: string | null;
    rackCode: string | null;
  };
  activeLoan: LoanDto | null;
}

export type QrLookupResult = QrMemberLookupDto | QrBookCopyLookupDto;

export interface LoanDto {
  id: string;
  loanCode: string;
  memberId: string;
  memberName: string;
  memberQrCode: string | null;
  bookCopyId: string;
  copyQrCode: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookCoverUrl: string | null;
  status: LoanStatus;
  borrowedAt: string;
  dueDate: DateString;
  returnedAt: string | null;
  returnCondition: ReturnCondition | null;
  renewalCount: number;
  maxRenewals: number;
  isOverdue: boolean;
  daysUntilDue: number;
  overdueDays: number;
}

export interface LoanRenewalDto {
  id: string;
  loanId: string;
  previousDueDate: DateString;
  newDueDate: DateString;
  renewedByName: string;
  renewedAt: string;
}

export interface FineDto {
  id: string;
  loanId: string;
  loanCode: string;
  memberId: string;
  memberName: string;
  bookTitle: string;
  type: FineType;
  amount: number;
  overdueDays: number;
  status: FineStatus;
  receiptNumber: string | null;
  paidAt: string | null;
  waivedReason: string | null;
  createdAt: string;
}

export interface LoanDetailDto extends LoanDto {
  notes: string | null;
  borrowedByStaffName: string;
  returnedByStaffName: string | null;
  renewals: LoanRenewalDto[];
  fines: FineDto[];
}

export interface ReturnPreviewDto {
  loan: LoanDto;
  overdueDays: number;
  lateFinePerDay: number;
  lateFineAmount: number;
  damagedFineDefault: number;
  lostFineDefault: number;
  memberOtherUnpaidFinesTotal: number;
}

export interface ReturnResultDto {
  loan: LoanDto;
  finesCreated: FineDto[];
  calculatedLines: FineLine[];
  totalFineAmount: number;
  paidNow: boolean;
  receiptNumber: string | null;
}

export interface FineReceiptDto {
  receiptNumber: string;
  paidAt: string;
  memberName: string;
  memberQrCode: string | null;
  staffName: string | null;
  libraryName: string;
  libraryAddress: string;
  fine: FineDto;
}
