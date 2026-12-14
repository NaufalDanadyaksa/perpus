import type { PrismaClient } from '../../src/generated/prisma/client.js';

interface OperatingHourSeed {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

const DEFAULT_OPERATING_HOURS: readonly OperatingHourSeed[] = [
  { dayOfWeek: 0, isOpen: false, openTime: '08:00', closeTime: '17:00' }, // Minggu tutup
  { dayOfWeek: 1, isOpen: true, openTime: '08:00', closeTime: '17:00' }, // Senin
  { dayOfWeek: 2, isOpen: true, openTime: '08:00', closeTime: '17:00' }, // Selasa
  { dayOfWeek: 3, isOpen: true, openTime: '08:00', closeTime: '17:00' }, // Rabu
  { dayOfWeek: 4, isOpen: true, openTime: '08:00', closeTime: '17:00' }, // Kamis
  { dayOfWeek: 5, isOpen: true, openTime: '08:00', closeTime: '17:00' }, // Jumat
  { dayOfWeek: 6, isOpen: true, openTime: '08:00', closeTime: '13:00' }, // Sabtu
];

export async function seedOperatingHours(prisma: PrismaClient): Promise<number> {
  const result = await prisma.operatingHour.createMany({
    data: DEFAULT_OPERATING_HOURS.map((item) => ({ ...item })),
    skipDuplicates: true,
  });

  return result.count;
}
