export const CHAT_ASSISTANT_NAME = 'Sastra' as const;

export const CHAT_ASSISTANT_TAGLINE = 'Asisten Pustakawan Virtual' as const;

export const CHAT_BUSY_MESSAGE = 'Pustakawan sedang sibuk, mohon coba beberapa saat lagi.' as const;

export const CHAT_GREETING =
  'Halo, saya Sastra, asisten pustakawan virtual. Ada yang bisa saya bantu seputar koleksi buku, jadwal, atau peminjaman Anda?' as const;

export const CHAT_LIMITS = {
  MAX_MESSAGE_CHARS: 1000,
  MAX_HISTORY_MESSAGES: 12,
  MAX_BOOK_RESULTS: 5,
  MAX_BOOK_CARDS: 5,
  MAX_SCHEDULE_DAYS: 14,
} as const;

export const CHAT_ROLES = ['user', 'assistant'] as const;
export type ChatRole = (typeof CHAT_ROLES)[number];

export const CHAT_REPLY_STATUSES = ['answered', 'busy'] as const;
export type ChatReplyStatus = (typeof CHAT_REPLY_STATUSES)[number];

export const CHAT_SCOPES = ['guest', 'member'] as const;
export type ChatScope = (typeof CHAT_SCOPES)[number];

export const CHAT_TOOL_NAMES = [
  'search_books',
  'get_book_detail',
  'list_categories',
  'get_library_schedule',
  'get_library_rules',
  'get_my_active_loans',
  'get_my_fines',
  'get_my_borrow_eligibility',
] as const;
export type ChatToolName = (typeof CHAT_TOOL_NAMES)[number];

export const CHAT_SUGGESTIONS_GUEST = [
  'Ada buku apa saja yang sedang tersedia?',
  'Kapan jam buka perpustakaan minggu ini?',
  'Bagaimana aturan peminjaman dan denda keterlambatan?',
  'Kategori buku apa saja yang ada di perpustakaan?',
] as const;

export const CHAT_SUGGESTIONS_MEMBER = [
  'Kapan jatuh tempo buku yang sedang saya pinjam?',
  'Apakah saya memiliki denda yang belum lunas?',
  'Apakah saya masih bisa meminjam buku baru?',
  'Carikan buku fiksi yang sedang tersedia',
] as const;
