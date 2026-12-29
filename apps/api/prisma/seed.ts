import 'dotenv/config';
import { utcDateToDateString } from '@perpus/shared';
import { prisma } from '../src/config/prisma.js';
import { seedCatalog } from './seed-data/catalog.js';
import { seedHolidays } from './seed-data/holidays.js';
import { seedOperatingHours } from './seed-data/operating-hours.js';
import { seedScenarios } from './seed-data/scenarios.js';
import { seedSettings } from './seed-data/settings.js';
import { SEED_USER_SPECS, seedUsers } from './seed-data/users.js';

async function main(): Promise<void> {
  console.log('Memulai proses seed database Perpus...');

  const settingsCreated = await seedSettings(prisma);
  console.log(`[1/6] System settings selesai (+${String(settingsCreated)} baru)`);

  const hoursCreated = await seedOperatingHours(prisma);
  console.log(`[2/6] Jam operasional selesai (+${String(hoursCreated)} baru)`);

  const holidaysCreated = await seedHolidays(prisma);
  console.log(`[3/6] Hari libur nasional selesai (+${String(holidaysCreated)} baru)`);

  const usersResult = await seedUsers(prisma);
  console.log(`[4/6] Pengguna selesai (+${String(usersResult.createdCount)} baru)`);

  const catalogResult = await seedCatalog(prisma);
  console.log(
    `[5/6] Katalog selesai (+${String(catalogResult.categoriesCreated)} kategori, +${String(catalogResult.racksCreated)} rak, +${String(catalogResult.booksCreated)} buku, +${String(catalogResult.copiesCreated)} eksemplar)`,
  );

  const scenariosResult = await seedScenarios(
    prisma,
    usersResult.byEmail,
    catalogResult.booksByKey,
  );
  if (scenariosResult.skipped) {
    console.log('[6/6] Skenario transaksi dilewati (data loans sudah ada)');
  } else {
    console.log(
      `[6/6] Skenario transaksi selesai (+${String(scenariosResult.loansCreated)} pinjaman, +${String(scenariosResult.finesCreated)} denda, +${String(scenariosResult.reviewsCreated)} ulasan)`,
    );
  }

  const passwordByEmail = new Map(SEED_USER_SPECS.map((spec) => [spec.email, spec.plainPassword]));
  const credentialRows = usersResult.list.map((user) => ({
    Role: user.role,
    Status: user.status,
    Email: user.email,
    Password: passwordByEmail.get(user.email) ?? '-',
    MemberQR: user.memberQrCode ?? '-',
  }));

  const [availableCopies, activeLoans] = await Promise.all([
    prisma.bookCopy.findMany({
      where: { status: 'AVAILABLE' },
      select: {
        qrCode: true,
        status: true,
        book: {
          select: {
            title: true,
            rack: { select: { code: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 5,
    }),
    prisma.loan.findMany({
      where: { status: 'BORROWED' },
      select: {
        loanCode: true,
        dueDate: true,
        member: { select: { email: true } },
        bookCopy: {
          select: {
            qrCode: true,
            book: { select: { title: true } },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    }),
  ]);

  console.log('\n=== Kredensial & QR Member ===');
  console.table(credentialRows);

  console.log('\n=== Contoh 5 QR Eksemplar Tersedia (AVAILABLE) ===');
  console.table(
    availableCopies.map((copy) => ({
      QRCode: copy.qrCode,
      Status: copy.status,
      Rak: copy.book.rack?.code ?? '-',
      Judul: copy.book.title,
    })),
  );

  console.log('\n=== QR Eksemplar Sedang Dipinjam (BORROWED) ===');
  console.table(
    activeLoans.map((loan) => ({
      QRCode: loan.bookCopy.qrCode,
      LoanCode: loan.loanCode,
      Member: loan.member.email,
      DueDate: utcDateToDateString(loan.dueDate),
      Judul: loan.bookCopy.book.title,
    })),
  );

  console.log('Seed selesai tanpa error.');
}

main()
  .catch((error: unknown) => {
    console.error('Seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
