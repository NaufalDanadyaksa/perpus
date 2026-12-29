import { CHAT_BUSY_MESSAGE } from '../constants/chat.js';

export const ERROR_CODES = {
  VALIDATION_ERROR: { status: 400, message: 'Mohon periksa kembali data yang Anda isi' },
  BAD_REQUEST: { status: 400, message: 'Permintaan tidak dapat diproses' },
  INVALID_FILE_TYPE: {
    status: 400,
    message: 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP',
  },
  FILE_TOO_LARGE: { status: 413, message: 'Ukuran file melebihi batas maksimal 2 MB' },
  UNAUTHENTICATED: {
    status: 401,
    message: 'Autentikasi diperlukan untuk mengakses sumber daya ini',
  },
  INVALID_CREDENTIALS: { status: 401, message: 'Email atau password salah' },
  TOKEN_EXPIRED: { status: 401, message: 'Sesi telah berakhir, silakan masuk kembali' },
  TOKEN_INVALID: { status: 401, message: 'Token autentikasi tidak valid' },
  FORBIDDEN: { status: 403, message: 'Anda tidak memiliki izin untuk melakukan aksi ini' },
  REVIEW_NOT_ELIGIBLE: {
    status: 403,
    message: 'Anda hanya dapat mengulas buku yang pernah dipinjam',
  },
  NOT_FOUND: { status: 404, message: 'Data tidak ditemukan' },
  QR_NOT_FOUND: { status: 404, message: 'Kode QR tidak terdaftar' },
  NO_ACTIVE_LOAN: { status: 404, message: 'Eksemplar ini tidak sedang dipinjam' },
  EMAIL_TAKEN: { status: 409, message: 'Email sudah terdaftar' },
  ISBN_TAKEN: { status: 409, message: 'ISBN sudah terdaftar pada buku lain' },
  HOLIDAY_EXISTS: { status: 409, message: 'Tanggal hari libur sudah terdaftar' },
  CATEGORY_EXISTS: { status: 409, message: 'Nama kategori sudah terdaftar' },
  RACK_CODE_EXISTS: { status: 409, message: 'Kode rak sudah terdaftar' },
  DUPLICATE_RESOURCE: { status: 409, message: 'Data sudah terdaftar' },
  COPY_NOT_AVAILABLE: { status: 409, message: 'Eksemplar buku tidak tersedia untuk dipinjam' },
  COPY_IS_BORROWED: {
    status: 409,
    message: 'Eksemplar sedang dipinjam; proses melalui pengembalian',
  },
  LOAN_ALREADY_RETURNED: { status: 409, message: 'Peminjaman ini sudah dikembalikan' },
  RENEWAL_CONFLICT: {
    status: 409,
    message: 'Peminjaman sedang diperbarui oleh permintaan lain, silakan coba lagi',
  },
  FINE_NOT_UNPAID: { status: 409, message: 'Denda sudah lunas atau dibebaskan' },
  FINE_NOT_PAID: {
    status: 409,
    message: 'Bukti pembayaran hanya tersedia untuk denda yang sudah lunas',
  },
  BOOK_HAS_ACTIVE_LOANS: {
    status: 409,
    message: 'Buku tidak dapat dihapus karena masih ada eksemplar yang dipinjam',
  },
  BOOK_HAS_LOAN_HISTORY: {
    status: 409,
    message:
      'Buku memiliki riwayat peminjaman dan tidak dapat dihapus; ubah status eksemplar ke Rusak atau Hilang',
  },
  COPY_HAS_ACTIVE_LOAN: {
    status: 409,
    message: 'Eksemplar tidak dapat dihapus karena sedang dipinjam',
  },
  COPY_HAS_LOAN_HISTORY: {
    status: 409,
    message: 'Eksemplar memiliki riwayat peminjaman; ubah status ke Rusak atau Hilang',
  },
  USER_HAS_HISTORY: {
    status: 409,
    message: 'Pengguna memiliki riwayat transaksi dan tidak dapat dihapus',
  },
  NOT_A_MEMBER: { status: 422, message: 'Pengguna bukan member perpustakaan' },
  MEMBER_SUSPENDED: { status: 422, message: 'Akun member sedang ditangguhkan' },
  MEMBER_HAS_UNPAID_FINES: {
    status: 422,
    message: 'Member masih memiliki denda yang belum dilunasi',
  },
  MEMBER_HAS_OVERDUE_LOANS: {
    status: 422,
    message: 'Member memiliki buku terlambat yang belum dikembalikan',
  },
  BORROW_QUOTA_EXCEEDED: { status: 422, message: 'Batas maksimal peminjaman telah tercapai' },
  DUPLICATE_TITLE_LOAN: { status: 422, message: 'Member sudah meminjam judul buku ini' },
  LOAN_OVERDUE_CANNOT_RENEW: {
    status: 422,
    message: 'Pinjaman yang sudah terlambat tidak dapat diperpanjang',
  },
  RENEWAL_LIMIT_REACHED: {
    status: 422,
    message: 'Batas maksimal perpanjangan pinjaman telah tercapai',
  },
  AI_NOT_CONFIGURED: {
    status: 422,
    message:
      'Sastra belum dapat diaktifkan karena layanan AI di server belum disiapkan. Hubungi pengelola teknis untuk melengkapi konfigurasi.',
  },
  RATE_LIMITED: { status: 429, message: 'Terlalu banyak percobaan, silakan coba lagi nanti' },
  CHAT_RATE_LIMITED: { status: 429, message: CHAT_BUSY_MESSAGE },
  QR_GENERATION_FAILED: {
    status: 500,
    message: 'Gagal membuat kode QR unik setelah beberapa percobaan',
  },
  NO_OPERATIONAL_DAY: {
    status: 500,
    message: 'Tidak ditemukan hari operasional yang buka dalam rentang jadwal',
  },
  INTERNAL_ERROR: { status: 500, message: 'Terjadi kesalahan internal pada server' },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ApiErrorBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details: unknown[];
  };
}
