import type { AuditAction } from '../constants/audit.js';
import type { Role } from '../constants/enums.js';
import type { DateString, DayOfWeek } from '../utils/date.js';
import type { OperatingStatusResult } from '../utils/operational-day.js';

export interface OperatingHourDto {
  id: string;
  dayOfWeek: DayOfWeek;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export interface HolidayDto {
  id: string;
  date: DateString;
  name: string;
  description: string | null;
}

export type OperatingStatusDto = OperatingStatusResult;

export interface SystemSettingsDto {
  libraryName: string;
  libraryAddress: string;
  maxBooksPerMember: number;
  loanDurationDays: number;
  maxRenewals: number;
  renewalDurationDays: number;
  lateFinePerDay: number;
  damagedFineDefault: number;
  lostFineDefault: number;
  aiChatEnabled: boolean;
}

export type PublicSettingsDto = Pick<
  SystemSettingsDto,
  | 'libraryName'
  | 'libraryAddress'
  | 'maxBooksPerMember'
  | 'loanDurationDays'
  | 'maxRenewals'
  | 'renewalDurationDays'
  | 'lateFinePerDay'
>;

export interface DashboardTrendPointDto {
  label: string;
  borrowed: number;
  returned: number;
}

export interface DashboardTopBookDto {
  bookId: string;
  title: string;
  author: string;
  coverUrl: string | null;
  borrowCount: number;
}

export interface DashboardOverdueLoanDto {
  loanId: string;
  loanCode: string;
  bookTitle: string;
  copyQrCode: string;
  memberName: string;
  memberEmail: string;
  memberPhone: string | null;
  dueDate: DateString;
  overdueDays: number;
  estimatedFine: number;
}

export interface DashboardDto {
  kpi: {
    totalBooks: number;
    totalCopies: number;
    availableCopies: number;
    borrowedCopies: number;
    damagedCopies: number;
    lostCopies: number;
    activeLoans: number;
    overdueLoans: number;
    activeMembers: number;
    unpaidFinesTotal: number;
    monthlyFineRevenue?: number;
  };
  trend: DashboardTrendPointDto[];
  topBooks: DashboardTopBookDto[];
  overdueLoans: DashboardOverdueLoanDto[];
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: Role | null;
  action: AuditAction;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}
