import bcrypt from 'bcryptjs';
import type { PrismaClient, Role, UserStatus } from '../../src/generated/prisma/client.js';
import { userPublicSelect, type PublicUserRecord } from '../../src/lib/selects.js';
import { generateUniqueQrCodes } from '../../src/modules/qr/qr-code.service.js';

export interface SeedUserSpec {
  name: string;
  email: string;
  plainPassword: string;
  phone: string;
  address: string;
  role: Role;
  status: UserStatus;
  suspendedReason?: string;
}

export const SEED_USER_SPECS: readonly SeedUserSpec[] = [
  {
    name: 'Administrator Perpustakaan',
    email: 'admin@perpus.local',
    plainPassword: 'Admin12345',
    phone: '081100000001',
    address: 'Jl. Aksara Raya No. 1, Jakarta Pusat',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
  {
    name: 'Petugas Sirkulasi',
    email: 'staff@perpus.local',
    plainPassword: 'Staff12345',
    phone: '081100000002',
    address: 'Jl. Aksara Raya No. 2, Jakarta Pusat',
    role: 'STAFF',
    status: 'ACTIVE',
  },
  {
    name: 'Ayu Lestari',
    email: 'member1@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000001',
    address: 'Jl. Menteng Dalam No. 14, Jakarta Selatan',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    name: 'Budi Santoso',
    email: 'member2@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000002',
    address: 'Jl. Tebet Barat IV No. 8, Jakarta Selatan',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    name: 'Citra Wijaya',
    email: 'member3@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000003',
    address: 'Jl. Kemanggisan Raya No. 22, Jakarta Barat',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    name: 'Dimas Pratama',
    email: 'member4@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000004',
    address: 'Jl. Rawamangun Muka No. 9, Jakarta Timur',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    name: 'Eka Putri Ramadhani',
    email: 'member5@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000005',
    address: 'Jl. Kelapa Gading Permai No. 31, Jakarta Utara',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    name: 'Fajar Nugroho',
    email: 'member6@perpus.local',
    plainPassword: 'Member12345',
    phone: '081200000006',
    address: 'Jl. Bintaro Jaya Sektor 5 No. 17, Tangerang Selatan',
    role: 'MEMBER',
    status: 'SUSPENDED',
    suspendedReason:
      'Pelanggaran berulang batas pengembalian buku dan belum menyelesaikan klarifikasi',
  },
];

export interface SeededUsersResult {
  createdCount: number;
  byEmail: Map<string, PublicUserRecord>;
  list: PublicUserRecord[];
}

export async function seedUsers(prisma: PrismaClient): Promise<SeededUsersResult> {
  const uniquePasswords = Array.from(new Set(SEED_USER_SPECS.map((spec) => spec.plainPassword)));
  const hashedPairs = await Promise.all(
    uniquePasswords.map(async (plain) => [plain, await bcrypt.hash(plain, 12)] as const),
  );
  const hashByPlain = new Map<string, string>(hashedPairs);

  const emails = SEED_USER_SPECS.map((spec) => spec.email);

  const { createdCount, users } = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findMany({
      where: { email: { in: emails } },
      select: { email: true },
    });
    const existingEmails = new Set(existing.map((user) => user.email));
    const missingSpecs = SEED_USER_SPECS.filter((spec) => !existingEmails.has(spec.email));

    let inserted = 0;
    if (missingSpecs.length > 0) {
      const missingMemberCount = missingSpecs.filter((spec) => spec.role === 'MEMBER').length;
      const memberQrCodes = await generateUniqueQrCodes(tx, missingMemberCount);
      let qrIndex = 0;

      const rowsToCreate = missingSpecs.map((spec) => {
        const passwordHash = hashByPlain.get(spec.plainPassword);
        if (!passwordHash) {
          throw new Error(`Hash password tidak ditemukan untuk ${spec.email}`);
        }

        let memberQrCode: string | null = null;
        if (spec.role === 'MEMBER') {
          const nextQr = memberQrCodes[qrIndex];
          if (!nextQr) {
            throw new Error('Jumlah kode QR member tidak mencukupi');
          }
          memberQrCode = nextQr;
          qrIndex += 1;
        }

        return {
          name: spec.name,
          email: spec.email,
          passwordHash,
          phone: spec.phone,
          address: spec.address,
          role: spec.role,
          status: spec.status,
          memberQrCode,
          suspendedReason: spec.suspendedReason ?? null,
        };
      });

      const created = await tx.user.createMany({
        data: rowsToCreate,
        skipDuplicates: true,
      });
      inserted = created.count;
    }

    const allSeeded = await tx.user.findMany({
      where: { email: { in: emails } },
      select: userPublicSelect,
      orderBy: { email: 'asc' },
    });

    return { createdCount: inserted, users: allSeeded };
  });

  const byEmail = new Map<string, PublicUserRecord>();
  for (const user of users) {
    byEmail.set(user.email, user);
  }

  return { createdCount, byEmail, list: users };
}
