import bcrypt from 'bcryptjs';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { seedOperatingHours } from '../prisma/seed-data/operating-hours.js';
import { seedSettings } from '../prisma/seed-data/settings.js';
import { prisma } from '../src/config/prisma.js';
import { resetClock } from '../src/lib/clock.js';

export const TEST_ADMIN_EMAIL = 'admin@perpus.local';
export const TEST_ADMIN_PASSWORD = 'Admin12345';
export const TEST_STAFF_EMAIL = 'staff@perpus.local';
export const TEST_STAFF_PASSWORD = 'Staff12345';

function assertSafeTestDatabase(): void {
  const url = process.env['DATABASE_URL'] ?? '';
  if (!url.includes('perpus_test')) {
    throw new Error(
      `Keamanan test harness: DATABASE_URL harus mengarah ke database perpus_test (diterima: "${url}")`,
    );
  }
}

export async function resetTestDatabase(): Promise<void> {
  assertSafeTestDatabase();

  // Satu statement TRUNCATE untuk seluruh tabel domain (kecuali _prisma_migrations)
  await prisma.$executeRaw`
    TRUNCATE TABLE
      "audit_logs",
      "document_counters",
      "system_settings",
      "holidays",
      "operating_hours",
      "notifications",
      "reviews",
      "fines",
      "loan_renewals",
      "loans",
      "book_copies",
      "book_categories",
      "books",
      "racks",
      "categories",
      "refresh_tokens",
      "users"
    RESTART IDENTITY CASCADE
  `;

  await seedSettings(prisma);
  await seedOperatingHours(prisma);

  const [adminPasswordHash, staffPasswordHash] = await Promise.all([
    bcrypt.hash(TEST_ADMIN_PASSWORD, 10),
    bcrypt.hash(TEST_STAFF_PASSWORD, 10),
  ]);

  await prisma.user.createMany({
    data: [
      {
        name: 'Administrator Test',
        email: TEST_ADMIN_EMAIL,
        passwordHash: adminPasswordHash,
        phone: '081100000001',
        address: 'Jl. Aksara Raya No. 1',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
      {
        name: 'Petugas Test',
        email: TEST_STAFF_EMAIL,
        passwordHash: staffPasswordHash,
        phone: '081100000002',
        address: 'Jl. Aksara Raya No. 2',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    ],
  });
}

beforeAll(async () => {
  await resetTestDatabase();
});

afterEach(() => {
  resetClock();
});

afterAll(async () => {
  resetClock();
  await prisma.$disconnect();
});
