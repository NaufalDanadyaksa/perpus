import type {
  CopyStatus,
  FineStatus,
  FineType,
  LoanStatus,
  NotificationType,
  ReturnCondition,
  Role,
  UserStatus,
} from './enums.js';

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Admin',
  STAFF: 'Petugas',
  MEMBER: 'Member',
};

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: 'AKTIF',
  SUSPENDED: 'DITANGGUHKAN',
};

export const COPY_STATUS_LABEL: Record<CopyStatus, string> = {
  AVAILABLE: 'Tersedia',
  BORROWED: 'Dipinjam',
  DAMAGED: 'Rusak',
  LOST: 'Hilang',
};

export const LOAN_STATUS_LABEL: Record<LoanStatus, string> = {
  BORROWED: 'Dipinjam',
  RETURNED: 'Dikembalikan',
};

export const RETURN_CONDITION_LABEL: Record<ReturnCondition, string> = {
  GOOD: 'Baik',
  DAMAGED: 'Rusak',
  LOST: 'Hilang',
};

export const FINE_TYPE_LABEL: Record<FineType, string> = {
  LATE: 'Keterlambatan',
  DAMAGED: 'Buku Rusak',
  LOST: 'Buku Hilang',
};

export const FINE_STATUS_LABEL: Record<FineStatus, string> = {
  UNPAID: 'Belum Lunas',
  PAID: 'Lunas',
  WAIVED: 'Dibebaskan',
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  DUE_REMINDER: 'Pengingat Jatuh Tempo',
  OVERDUE_ALERT: 'Peringatan Terlambat',
  LOAN_CREATED: 'Peminjaman Baru',
  LOAN_RETURNED: 'Pengembalian Buku',
  LOAN_RENEWED: 'Perpanjangan Pinjaman',
  FINE_ISSUED: 'Denda Diterbitkan',
  FINE_PAID: 'Denda Dilunasi',
  ACCOUNT_STATUS: 'Status Akun',
  SYSTEM: 'Sistem',
};

export const DAY_OF_WEEK_LABEL: Record<number, string> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};
