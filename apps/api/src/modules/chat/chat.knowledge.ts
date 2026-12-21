import { formatRupiah, type PublicSettingsDto } from '@perpus/shared';

export interface LibraryRulesKnowledge {
  libraryName: string;
  libraryAddress: string | null;
  policies: {
    maxBooksPerMember: number;
    loanDurationDays: number;
    maxRenewals: number;
    renewalDurationDays: number;
    lateFinePerDay: number;
    lateFinePerDayFormatted: string;
  };
  procedures: {
    registration: string;
    borrowing: string;
    returning: string;
    renewal: string;
    damagedOrLost: string;
    finePayment: string;
  };
}

export function buildLibraryRulesKnowledge(settings: PublicSettingsDto): LibraryRulesKnowledge {
  const fineFormatted = formatRupiah(settings.lateFinePerDay);
  const maxBooks = String(settings.maxBooksPerMember);
  const loanDays = String(settings.loanDurationDays);
  const maxRenewals = String(settings.maxRenewals);
  const renewDays = String(settings.renewalDurationDays);

  return {
    libraryName: settings.libraryName,
    libraryAddress: settings.libraryAddress.trim().length > 0 ? settings.libraryAddress : null,
    policies: {
      maxBooksPerMember: settings.maxBooksPerMember,
      loanDurationDays: settings.loanDurationDays,
      maxRenewals: settings.maxRenewals,
      renewalDurationDays: settings.renewalDurationDays,
      lateFinePerDay: settings.lateFinePerDay,
      lateFinePerDayFormatted: fineFormatted,
    },
    procedures: {
      registration:
        'Pengunjung dapat mendaftar secara mandiri melalui halaman Daftar Akun (/register) atau meminta bantuan petugas perpustakaan. Setelah terdaftar, anggota langsung mendapatkan Kartu Perpustakaan Digital berkode QR.',
      borrowing: `Peminjaman dilakukan di counter petugas dengan menunjukkan Kartu Perpustakaan Digital (kode QR) dan buku yang dipilih. Setiap anggota dapat meminjam maksimal ${maxBooks} buku secara bersamaan selama ${loanDays} hari operasional (tidak boleh meminjam judul yang sama bersamaan, sedang ditangguhkan, memiliki denda belum lunas, atau pinjaman terlambat).`,
      returning: `Pengembalian dilakukan di counter petugas. Keterlambatan hanya dihitung pada hari operasional perpustakaan buka (hari tutup dan hari libur nasional tidak dihitung). Tarif denda keterlambatan adalah ${fineFormatted} per hari operasional.`,
      renewal: `Peminjaman dapat diperpanjang maksimal ${maxRenewals} kali dengan tambahan durasi ${renewDays} hari operasional melalui halaman Pinjaman Saya (/member/loans) atau petugas counter, selama pinjaman belum terlambat dan anggota tidak memiliki denda belum lunas.`,
      damagedOrLost:
        'Jika buku rusak atau hilang, segera laporkan kepada petugas saat pengembalian di counter. Besaran denda penggantian ditentukan oleh petugas sesuai kondisi buku dan ketentuan perpustakaan.',
      finePayment:
        'Pembayaran denda dilakukan langsung di counter petugas perpustakaan. Setelah lunas, anggota dapat melihat riwayat dan bukti pembayaran melalui portal member.',
    },
  };
}
