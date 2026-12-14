import { randomUUID } from 'node:crypto';
import {
  addCalendarDays,
  addOperationalDays,
  buildDocumentNumber,
  buildOperatingCalendar,
  calculateLateFine,
  countOverdueOperationalDays,
  dateStringToUtcDate,
  DEFAULT_SETTINGS,
  toLocalDateString,
  utcDateToDateString,
  type DateString,
} from '@perpus/shared';
import type {
  FineStatus,
  FineType,
  LoanStatus,
  PrismaClient,
  ReturnCondition,
} from '../../src/generated/prisma/client.js';
import type { PublicUserRecord } from '../../src/lib/selects.js';
import type { SeededBookInfo } from './catalog.js';

interface HistoricalLoanSpec {
  memberEmail: string;
  bookKey: string;
  copyIndex: number;
  daysAgoBorrowed: number;
  returnOffsetFromDue: number; // <= 0 tepat waktu, > 0 terlambat hari kalender
  review?: {
    rating: number;
    comment: string;
  };
  fineStatus?: 'UNPAID' | 'PAID';
}

const HISTORICAL_LOANS: readonly HistoricalLoanSpec[] = [
  // Member 1 (Ayu): Fiksi + Sejarah
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'laskar-pelangi',
    copyIndex: 0,
    daysAgoBorrowed: 112,
    returnOffsetFromDue: -1,
    review: {
      rating: 5,
      comment: 'Sangat menginspirasi, karakter anak-anak Belitung terasa hidup.',
    },
  },
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'sang-pemimpi',
    copyIndex: 0,
    daysAgoBorrowed: 96,
    returnOffsetFromDue: 0,
    review: { rating: 5, comment: 'Kelanjutan yang emosional dan penuh semangat mengejar mimpi.' },
  },
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'bumi-manusia',
    copyIndex: 0,
    daysAgoBorrowed: 78,
    returnOffsetFromDue: -2,
    review: { rating: 5, comment: 'Karya sastra sejarah terbaik, bahasa dan alurnya sangat kuat.' },
  },
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'laut-bercerita',
    copyIndex: 0,
    daysAgoBorrowed: 59,
    returnOffsetFromDue: 0,
    review: {
      rating: 5,
      comment: 'Menyentuh dan membuka perspektif sejarah dengan gaya bertutur rapi.',
    },
  },
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'perahu-kertas',
    copyIndex: 0,
    daysAgoBorrowed: 41,
    returnOffsetFromDue: -1,
    review: { rating: 4, comment: 'Ringan namun tetap hangat dibaca di akhir pekan.' },
  },
  {
    memberEmail: 'member1@perpus.local',
    bookKey: 'sapiens',
    copyIndex: 0,
    daysAgoBorrowed: 24,
    returnOffsetFromDue: 0,
    review: {
      rating: 5,
      comment: 'Membaca ulang sejarah manusia dengan sudut pandang yang segar.',
    },
  },

  // Member 2 (Budi): Fiksi + Pengembangan Diri (overlap Fiksi dengan Member 1)
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'laskar-pelangi',
    copyIndex: 1,
    daysAgoBorrowed: 108,
    returnOffsetFromDue: 0,
    review: { rating: 5, comment: 'Buku wajib baca lintas generasi, penuh harapan.' },
  },
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'bumi-manusia',
    copyIndex: 1,
    daysAgoBorrowed: 88,
    returnOffsetFromDue: -1,
    review: { rating: 4, comment: 'Detail sejarahnya mendalam, butuh fokus tapi sangat sepadan.' },
  },
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'negeri-5-menara',
    copyIndex: 0,
    daysAgoBorrowed: 70,
    returnOffsetFromDue: 3, // telat & sudah dibayar (PAID)
    fineStatus: 'PAID',
    review: { rating: 4, comment: 'Semangat persahabatan dan disiplin pesantrennya terasa nyata.' },
  },
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'pulang-tere-liye',
    copyIndex: 0,
    daysAgoBorrowed: 51,
    returnOffsetFromDue: 0,
    review: { rating: 4, comment: 'Alurnya cepat dan sulit berhenti membaca sebelum tuntas.' },
  },
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'atomic-habits',
    copyIndex: 0,
    daysAgoBorrowed: 35,
    returnOffsetFromDue: -2,
    review: {
      rating: 5,
      comment: 'Langkah-langkah membangun kebiasaan baru mudah langsung dipraktikkan.',
    },
  },
  {
    memberEmail: 'member2@perpus.local',
    bookKey: 'hujan-tere-liye',
    copyIndex: 0,
    daysAgoBorrowed: 18,
    returnOffsetFromDue: 0,
  },

  // Member 3 (Citra): Teknologi + Sains
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'clean-code',
    copyIndex: 0,
    daysAgoBorrowed: 115,
    returnOffsetFromDue: -1,
    review: { rating: 5, comment: 'Referensi utama untuk menjaga kualitas kode tim rekayasa.' },
  },
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'clean-architecture',
    copyIndex: 0,
    daysAgoBorrowed: 92,
    returnOffsetFromDue: 0,
    review: { rating: 5, comment: 'Penjelasan batas dependensi antar layer sangat jernih.' },
  },
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'ddia',
    copyIndex: 0,
    daysAgoBorrowed: 73,
    returnOffsetFromDue: -1,
    review: {
      rating: 5,
      comment: 'Buku terbaik untuk memahami internal basis data dan sistem terdistribusi.',
    },
  },
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'cosmos',
    copyIndex: 0,
    daysAgoBorrowed: 55,
    returnOffsetFromDue: 0,
    review: { rating: 5, comment: 'Menyatukan sains dan filosofi secara indah dan mudah dicerna.' },
  },
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'pale-blue-dot',
    copyIndex: 0,
    daysAgoBorrowed: 38,
    returnOffsetFromDue: -1,
    review: { rating: 4, comment: 'Membuat kita lebih menghargai bumi sebagai rumah bersama.' },
  },
  {
    memberEmail: 'member3@perpus.local',
    bookKey: 'pragmatic-programmer',
    copyIndex: 0,
    daysAgoBorrowed: 21,
    returnOffsetFromDue: 0,
  },

  // Member 4 (Dimas): Teknologi + Bisnis (overlap Teknologi dengan Member 3)
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'clean-code',
    copyIndex: 1,
    daysAgoBorrowed: 105,
    returnOffsetFromDue: 0,
    review: {
      rating: 4,
      comment: 'Contoh refactoring membantu memperbaiki kebiasaan menulis fungsi panjang.',
    },
  },
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'ddia',
    copyIndex: 1,
    daysAgoBorrowed: 84,
    returnOffsetFromDue: -1,
    review: { rating: 5, comment: 'Sangat padat informasi, layak dibaca perlahan bab demi bab.' },
  },
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'lean-startup',
    copyIndex: 0,
    daysAgoBorrowed: 66,
    returnOffsetFromDue: 0,
    review: {
      rating: 4,
      comment: 'Konsep build-measure-learn relevan untuk validasi ide produk digital.',
    },
  },
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'psychology-of-money',
    copyIndex: 0,
    daysAgoBorrowed: 47,
    returnOffsetFromDue: -1,
    review: {
      rating: 5,
      comment: 'Cerita pendek di tiap bab membuat prinsip keuangan terasa membumi.',
    },
  },
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'same-as-ever',
    copyIndex: 0,
    daysAgoBorrowed: 31,
    returnOffsetFromDue: 0,
    review: {
      rating: 4,
      comment: 'Ringkas dan tajam membahas pola perilaku manusia yang berulang.',
    },
  },
  {
    memberEmail: 'member4@perpus.local',
    bookKey: 'effective-executive',
    copyIndex: 0,
    daysAgoBorrowed: 16,
    returnOffsetFromDue: 4, // telat & UNPAID -> skenario member4 denda belum lunas
    fineStatus: 'UNPAID',
    review: { rating: 4, comment: 'Klasik manajemen yang prinsip prioritasnya tetap relevan.' },
  },

  // Member 5 (Eka): Sejarah + Sains + Bisnis (jembatan lintas cluster)
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'sapiens',
    copyIndex: 1,
    daysAgoBorrowed: 100,
    returnOffsetFromDue: -1,
    review: {
      rating: 5,
      comment: 'Sangat menggugah cara berpikir tentang uang, hukum, dan peradaban.',
    },
  },
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'homo-deus',
    copyIndex: 0,
    daysAgoBorrowed: 81,
    returnOffsetFromDue: 0,
    review: {
      rating: 4,
      comment: 'Prediksi tentang algoritma dan masa depan kerja sangat menarik.',
    },
  },
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'cosmos',
    copyIndex: 1,
    daysAgoBorrowed: 63,
    returnOffsetFromDue: -2,
    review: { rating: 5, comment: 'Salah satu buku sains populer paling inspiratif.' },
  },
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'psychology-of-money',
    copyIndex: 1,
    daysAgoBorrowed: 44,
    returnOffsetFromDue: 0,
    review: {
      rating: 4,
      comment: 'Mengingatkan bahwa konsistensi lebih penting daripada hasil instan.',
    },
  },
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'atomic-habits',
    copyIndex: 1,
    daysAgoBorrowed: 28,
    returnOffsetFromDue: -1,
    review: { rating: 5, comment: 'Sangat membantu menata rutinitas membaca harian.' },
  },
  {
    memberEmail: 'member5@perpus.local',
    bookKey: 'supernova-ksatria',
    copyIndex: 0,
    daysAgoBorrowed: 14,
    returnOffsetFromDue: 0,
    review: {
      rating: 3,
      comment: 'Konsepnya unik dan imajinatif, meski beberapa bagian cukup abstrak.',
    },
  },
];

export interface SeedScenariosResult {
  skipped: boolean;
  loansCreated: number;
  finesCreated: number;
  reviewsCreated: number;
}

class CounterAllocator {
  private readonly counters = new Map<string, number>();

  next(prefix: 'LN' | 'RC', date: DateString): string {
    const key = `${prefix}-${date.replaceAll('-', '')}`;
    const nextValue = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, nextValue);
    return buildDocumentNumber(prefix, date, nextValue);
  }

  toRows(): Array<{ key: string; value: number }> {
    return Array.from(this.counters.entries()).map(([key, value]) => ({ key, value }));
  }
}

function localMorningInstant(date: DateString): Date {
  // 09:30 WIB = 02:30 UTC
  return new Date(`${date}T02:30:00.000Z`);
}

function localAfternoonInstant(date: DateString): Date {
  // 15:00 WIB = 08:00 UTC
  return new Date(`${date}T08:00:00.000Z`);
}

function requireUser(byEmail: Map<string, PublicUserRecord>, email: string): PublicUserRecord {
  const user = byEmail.get(email);
  if (!user) {
    throw new Error(`User seed tidak ditemukan: ${email}`);
  }
  return user;
}

function requireCopy(booksByKey: Map<string, SeededBookInfo>, bookKey: string, copyIndex: number) {
  const book = booksByKey.get(bookKey);
  if (!book) {
    throw new Error(`Buku seed tidak ditemukan: ${bookKey}`);
  }
  const copy = book.copies[copyIndex];
  if (!copy) {
    throw new Error(`Eksemplar #${String(copyIndex)} tidak ditemukan untuk buku ${bookKey}`);
  }
  return { book, copy };
}

export async function seedScenarios(
  prisma: PrismaClient,
  usersByEmail: Map<string, PublicUserRecord>,
  booksByKey: Map<string, SeededBookInfo>,
): Promise<SeedScenariosResult> {
  const existingLoansCount = await prisma.loan.count();
  if (existingLoansCount > 0) {
    return {
      skipped: true,
      loansCreated: 0,
      finesCreated: 0,
      reviewsCreated: 0,
    };
  }

  const [operatingHours, holidays] = await Promise.all([
    prisma.operatingHour.findMany({
      select: { dayOfWeek: true, isOpen: true },
    }),
    prisma.holiday.findMany({
      select: { date: true },
    }),
  ]);

  const calendar = buildOperatingCalendar(
    operatingHours,
    holidays.map((holiday) => utcDateToDateString(holiday.date)),
  );

  const timeZone = process.env['APP_TIMEZONE'] ?? 'Asia/Jakarta';
  const today = toLocalDateString(new Date(), timeZone);
  const staff = requireUser(usersByEmail, 'staff@perpus.local');
  const allocator = new CounterAllocator();

  const loanRows: Array<{
    id: string;
    loanCode: string;
    memberId: string;
    bookCopyId: string;
    borrowedAt: Date;
    dueDate: Date;
    returnedAt: Date | null;
    status: LoanStatus;
    renewalCount: number;
    returnCondition: ReturnCondition | null;
    returnNotes: string | null;
    borrowedByStaffId: string;
    returnedByStaffId: string | null;
  }> = [];

  const fineRows: Array<{
    id: string;
    receiptNumber: string | null;
    loanId: string;
    memberId: string;
    type: FineType;
    overdueDays: number;
    amount: number;
    status: FineStatus;
    notes: string | null;
    paidAt: Date | null;
    paidByStaffId: string | null;
  }> = [];

  const reviewRows: Array<{
    bookId: string;
    userId: string;
    rating: number;
    comment: string;
  }> = [];

  // 1. 30 pinjaman historis RETURNED (termasuk 1 denda PAID untuk member2 & 1 denda UNPAID untuk member4)
  for (const spec of HISTORICAL_LOANS) {
    const member = requireUser(usersByEmail, spec.memberEmail);
    const { book, copy } = requireCopy(booksByKey, spec.bookKey, spec.copyIndex);

    const borrowDate = addCalendarDays(today, -spec.daysAgoBorrowed);
    const dueDate = addOperationalDays(borrowDate, DEFAULT_SETTINGS.loanDurationDays, calendar);
    const candidateReturnDate = addCalendarDays(dueDate, spec.returnOffsetFromDue);
    const returnDate = candidateReturnDate > today ? today : candidateReturnDate;

    const loanId = randomUUID();
    const loanCode = allocator.next('LN', borrowDate);

    loanRows.push({
      id: loanId,
      loanCode,
      memberId: member.id,
      bookCopyId: copy.id,
      borrowedAt: localMorningInstant(borrowDate),
      dueDate: dateStringToUtcDate(dueDate),
      returnedAt: localAfternoonInstant(returnDate),
      status: 'RETURNED',
      renewalCount: 0,
      returnCondition: 'GOOD',
      returnNotes: null,
      borrowedByStaffId: staff.id,
      returnedByStaffId: staff.id,
    });

    if (spec.fineStatus) {
      const computedOverdue = countOverdueOperationalDays(dueDate, returnDate, calendar);
      const overdueDays = Math.max(computedOverdue, 1);
      const amount = calculateLateFine(overdueDays, DEFAULT_SETTINGS.lateFinePerDay);
      const isPaid = spec.fineStatus === 'PAID';

      fineRows.push({
        id: randomUUID(),
        receiptNumber: isPaid ? allocator.next('RC', returnDate) : null,
        loanId,
        memberId: member.id,
        type: 'LATE',
        overdueDays,
        amount,
        status: spec.fineStatus,
        notes: isPaid
          ? 'Pelunasan denda keterlambatan tunai di counter'
          : 'Denda keterlambatan pengembalian belum dilunasi',
        paidAt: isPaid ? localAfternoonInstant(returnDate) : null,
        paidByStaffId: isPaid ? staff.id : null,
      });
    }

    if (spec.review) {
      reviewRows.push({
        bookId: book.id,
        userId: member.id,
        rating: spec.review.rating,
        comment: spec.review.comment,
      });
    }
  }

  // 2. Member 3: 1 pinjaman aktif OVERDUE (dueDate = 5 hari lalu)
  const member3 = requireUser(usersByEmail, 'member3@perpus.local');
  const overdueTarget = requireCopy(booksByKey, 'making-sense-stream', 0);
  const overdueBorrowDate = addCalendarDays(today, -12);
  const overdueDueDate = addCalendarDays(today, -5);
  loanRows.push({
    id: randomUUID(),
    loanCode: allocator.next('LN', overdueBorrowDate),
    memberId: member3.id,
    bookCopyId: overdueTarget.copy.id,
    borrowedAt: localMorningInstant(overdueBorrowDate),
    dueDate: dateStringToUtcDate(overdueDueDate),
    returnedAt: null,
    status: 'BORROWED',
    renewalCount: 0,
    returnCondition: null,
    returnNotes: null,
    borrowedByStaffId: staff.id,
    returnedByStaffId: null,
  });

  // 3. Member 1: 1 pinjaman aktif jatuh tempo BESOK (uji cron H-1)
  const member1 = requireUser(usersByEmail, 'member1@perpus.local');
  const dueTomorrowTarget = requireCopy(booksByKey, 'anak-semua-bangsa', 0);
  const dueTomorrowBorrowDate = addCalendarDays(today, -6);
  const dueTomorrowDate = addCalendarDays(today, 1);
  loanRows.push({
    id: randomUUID(),
    loanCode: allocator.next('LN', dueTomorrowBorrowDate),
    memberId: member1.id,
    bookCopyId: dueTomorrowTarget.copy.id,
    borrowedAt: localMorningInstant(dueTomorrowBorrowDate),
    dueDate: dateStringToUtcDate(dueTomorrowDate),
    returnedAt: null,
    status: 'BORROWED',
    renewalCount: 0,
    returnCondition: null,
    returnNotes: null,
    borrowedByStaffId: staff.id,
    returnedByStaffId: null,
  });

  // 4. 1 eksemplar DAMAGED & 1 eksemplar LOST (bukan yang sedang dipinjam)
  const damagedTarget = requireCopy(booksByKey, 'laskar-pelangi', 3);
  const lostTarget = requireCopy(booksByKey, 'clean-code', 3);

  const counterRows = allocator.toRows();

  await prisma.$transaction(async (tx) => {
    await tx.documentCounter.createMany({
      data: counterRows,
      skipDuplicates: true,
    });

    await tx.loan.createMany({
      data: loanRows,
    });

    await tx.bookCopy.updateMany({
      where: {
        id: { in: [overdueTarget.copy.id, dueTomorrowTarget.copy.id] },
      },
      data: { status: 'BORROWED' },
    });

    await tx.bookCopy.update({
      where: { id: damagedTarget.copy.id },
      data: {
        status: 'DAMAGED',
        conditionNotes: 'Jilid lepas di bagian tengah halaman',
      },
    });

    await tx.bookCopy.update({
      where: { id: lostTarget.copy.id },
      data: {
        status: 'LOST',
        conditionNotes: 'Dilaporkan hilang saat inventarisasi berkala',
      },
    });

    if (fineRows.length > 0) {
      await tx.fine.createMany({
        data: fineRows,
      });
    }

    if (reviewRows.length > 0) {
      await tx.review.createMany({
        data: reviewRows,
        skipDuplicates: true,
      });
    }
  });

  // Recalculate averageRating & reviewCount per buku: 1 query groupBy + 1 $transaction batch array
  const ratingAggregates = await prisma.review.groupBy({
    by: ['bookId'],
    where: { isHidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });

  if (ratingAggregates.length > 0) {
    await prisma.$transaction(
      ratingAggregates.map((agg) =>
        prisma.book.update({
          where: { id: agg.bookId },
          data: {
            averageRating: Number((agg._avg.rating ?? 0).toFixed(2)),
            reviewCount: agg._count._all,
          },
        }),
      ),
    );
  }

  return {
    skipped: false,
    loansCreated: loanRows.length,
    finesCreated: fineRows.length,
    reviewsCreated: reviewRows.length,
  };
}
