export const ROLES = ['ADMIN', 'STAFF', 'MEMBER'] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const COPY_STATUSES = ['AVAILABLE', 'BORROWED', 'DAMAGED', 'LOST'] as const;
export type CopyStatus = (typeof COPY_STATUSES)[number];

export const LOAN_STATUSES = ['BORROWED', 'RETURNED'] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const RETURN_CONDITIONS = ['GOOD', 'DAMAGED', 'LOST'] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];

export const FINE_TYPES = ['LATE', 'DAMAGED', 'LOST'] as const;
export type FineType = (typeof FINE_TYPES)[number];

export const FINE_STATUSES = ['UNPAID', 'PAID', 'WAIVED'] as const;
export type FineStatus = (typeof FINE_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'DUE_REMINDER',
  'OVERDUE_ALERT',
  'LOAN_CREATED',
  'LOAN_RETURNED',
  'LOAN_RENEWED',
  'FINE_ISSUED',
  'FINE_PAID',
  'ACCOUNT_STATUS',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
