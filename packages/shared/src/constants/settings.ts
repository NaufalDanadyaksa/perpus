export const SETTING_KEYS = [
  'library_name',
  'library_address',
  'max_books_per_member',
  'loan_duration_days',
  'max_renewals',
  'renewal_duration_days',
  'late_fine_per_day',
  'damaged_fine_default',
  'lost_fine_default',
  'ai_chat_enabled',
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export const PUBLIC_SETTING_KEYS = [
  'library_name',
  'library_address',
  'max_books_per_member',
  'loan_duration_days',
  'max_renewals',
  'renewal_duration_days',
  'late_fine_per_day',
] as const;

export type PublicSettingKey = (typeof PUBLIC_SETTING_KEYS)[number];

export const SETTING_KEY_TO_FIELD = {
  library_name: 'libraryName',
  library_address: 'libraryAddress',
  max_books_per_member: 'maxBooksPerMember',
  loan_duration_days: 'loanDurationDays',
  max_renewals: 'maxRenewals',
  renewal_duration_days: 'renewalDurationDays',
  late_fine_per_day: 'lateFinePerDay',
  damaged_fine_default: 'damagedFineDefault',
  lost_fine_default: 'lostFineDefault',
  ai_chat_enabled: 'aiChatEnabled',
} as const;

export type SettingField = (typeof SETTING_KEY_TO_FIELD)[SettingKey];

export const FIELD_TO_SETTING_KEY: Record<SettingField, SettingKey> = {
  libraryName: 'library_name',
  libraryAddress: 'library_address',
  maxBooksPerMember: 'max_books_per_member',
  loanDurationDays: 'loan_duration_days',
  maxRenewals: 'max_renewals',
  renewalDurationDays: 'renewal_duration_days',
  lateFinePerDay: 'late_fine_per_day',
  damagedFineDefault: 'damaged_fine_default',
  lostFineDefault: 'lost_fine_default',
  aiChatEnabled: 'ai_chat_enabled',
};

export const DEFAULT_SETTINGS = {
  libraryName: 'Perpustakaan Digital',
  libraryAddress: '',
  maxBooksPerMember: 3,
  loanDurationDays: 7,
  maxRenewals: 1,
  renewalDurationDays: 7,
  lateFinePerDay: 2000,
  damagedFineDefault: 25000,
  lostFineDefault: 75000,
  aiChatEnabled: false,
} as const;

export const SETTING_DESCRIPTIONS: Record<SettingKey, string> = {
  library_name: 'Nama perpustakaan (tampil di navbar, kartu digital, label QR)',
  library_address: 'Alamat perpustakaan',
  max_books_per_member: 'Batas maksimal buku yang boleh dipinjam bersamaan per member',
  loan_duration_days: 'Durasi peminjaman standar (hari)',
  max_renewals: 'Maksimal berapa kali 1 peminjaman boleh diperpanjang',
  renewal_duration_days: 'Tambahan durasi hari setiap kali perpanjangan',
  late_fine_per_day: 'Tarif denda keterlambatan per hari operasional (Rupiah)',
  damaged_fine_default: 'Nominal default denda buku rusak (Rupiah, bisa disesuaikan saat return)',
  lost_fine_default: 'Nominal default denda buku hilang (Rupiah, bisa disesuaikan saat return)',
  ai_chat_enabled: 'Aktifkan Sastra, asisten CS AI di halaman publik dan portal member',
};
