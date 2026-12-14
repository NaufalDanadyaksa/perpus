import { dateStringToUtcDate, type DateString } from '@perpus/shared';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

interface HolidaySeed {
  date: DateString;
  name: string;
  description?: string;
}

const NATIONAL_HOLIDAYS: readonly HolidaySeed[] = [
  { date: '2026-12-25', name: 'Hari Raya Natal', description: 'Libur nasional' },
  { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi', description: 'Libur nasional' },
  { date: '2027-01-06', name: 'Isra Mikraj Nabi Muhammad SAW', description: 'Libur nasional' },
  { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili', description: 'Libur nasional' },
  {
    date: '2027-03-09',
    name: 'Hari Suci Nyepi Tahun Baru Saka 1949',
    description: 'Libur nasional',
  },
  { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 Hijriah', description: 'Libur nasional' },
  {
    date: '2027-03-11',
    name: 'Hari Raya Idulfitri 1448 Hijriah (Hari Kedua)',
    description: 'Libur nasional',
  },
  { date: '2027-03-26', name: 'Wafat Yesus Kristus', description: 'Libur nasional' },
  { date: '2027-05-01', name: 'Hari Buruh Internasional', description: 'Libur nasional' },
  { date: '2027-05-06', name: 'Kenaikan Yesus Kristus', description: 'Libur nasional' },
  { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 Hijriah', description: 'Libur nasional' },
  { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE', description: 'Libur nasional' },
  { date: '2027-06-01', name: 'Hari Lahir Pancasila', description: 'Libur nasional' },
  { date: '2027-06-06', name: 'Tahun Baru Islam 1449 Hijriah', description: 'Libur nasional' },
  {
    date: '2027-08-17',
    name: 'Hari Kemerdekaan Republik Indonesia',
    description: 'Libur nasional',
  },
  { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW', description: 'Libur nasional' },
  { date: '2027-12-25', name: 'Hari Raya Natal', description: 'Libur nasional' },
];

export async function seedHolidays(prisma: PrismaClient): Promise<number> {
  const result = await prisma.holiday.createMany({
    data: NATIONAL_HOLIDAYS.map((holiday) => ({
      date: dateStringToUtcDate(holiday.date),
      name: holiday.name,
      description: holiday.description ?? null,
    })),
    skipDuplicates: true,
  });

  return result.count;
}
