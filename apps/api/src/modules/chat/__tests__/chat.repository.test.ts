import { dateStringToUtcDate } from '@perpus/shared';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../config/prisma.js';
import { resetClock, setClockForTesting } from '../../../lib/clock.js';
import {
  extractSearchKeywords,
  getBookDetailForChat,
  getScheduleForChat,
  listCategoriesForChat,
  searchBooksForChat,
} from '../chat.repository.js';

describe('chat.repository', () => {
  let laskarBookId = '';
  let emptyStockBookId = '';

  beforeAll(async () => {
    const rack = await prisma.rack.create({
      data: {
        code: 'CHT-01',
        name: 'Rak Chat Uji',
        location: 'Lantai 1 · Zona A',
      },
    });

    const [catFiksi, catTeknologi] = await Promise.all([
      prisma.category.create({
        data: { name: 'Fiksi Chat', slug: 'fiksi-chat', description: 'Novel dan cerita fiksi' },
      }),
      prisma.category.create({
        data: {
          name: 'Teknologi Chat',
          slug: 'teknologi-chat',
          description: 'Buku pemrograman dan komputer',
        },
      }),
    ]);

    const longSynopsis = 'Sinopsis panjang tentang perjuangan pendidikan di Belitung. '.repeat(15);

    const book1 = await prisma.book.create({
      data: {
        title: 'Laskar Pelangi',
        author: 'Andrea Hirata',
        publisher: 'Bentang Pustaka',
        publishYear: 2005,
        synopsis: longSynopsis,
        pages: 529,
        rackId: rack.id,
        averageRating: 4.8,
        reviewCount: 12,
        categories: {
          create: [{ categoryId: catFiksi.id }],
        },
        copies: {
          create: [
            { qrCode: 'ChB01', status: 'AVAILABLE' },
            { qrCode: 'ChB02', status: 'AVAILABLE' },
            { qrCode: 'ChB03', status: 'BORROWED' },
            { qrCode: 'ChB04', status: 'DAMAGED' },
            { qrCode: 'ChB05', status: 'LOST' },
          ],
        },
      },
    });
    laskarBookId = book1.id;

    const book2 = await prisma.book.create({
      data: {
        title: 'Arsitektur Sistem Terdistribusi',
        author: 'Budi Raharjo',
        publisher: 'Informatika',
        publishYear: 2024,
        synopsis: 'Panduan praktis membangun layanan backend yang tangguh.',
        rackId: rack.id,
        averageRating: 4.5,
        reviewCount: 4,
        categories: {
          create: [{ categoryId: catTeknologi.id }],
        },
        copies: {
          create: [
            { qrCode: 'ChB06', status: 'BORROWED' },
            { qrCode: 'ChB07', status: 'DAMAGED' },
          ],
        },
      },
    });
    emptyStockBookId = book2.id;
  });

  afterEach(() => {
    resetClock();
  });

  it('extracts deduplicated meaningful keywords up to 5 tokens and falls back if only stopwords', () => {
    expect(extractSearchKeywords('Carikan buku Laskar Pelangi yang bagus di Belitung!')).toEqual([
      'laskar',
      'pelangi',
      'bagus',
      'belitung',
    ]);
    expect(extractSearchKeywords('satu dua tiga empat lima enam tujuh')).toHaveLength(5);
    expect(extractSearchKeywords('buku')).toEqual(['buku']);
  });

  it('searches books by keyword, category, author, availableOnly, and counts only AVAILABLE stock without leaking qrCode', async () => {
    const byKeyword = await searchBooksForChat({ query: 'Laskar Pelangi' });
    expect(byKeyword).toHaveLength(1);
    expect(byKeyword[0]).toMatchObject({
      id: laskarBookId,
      title: 'Laskar Pelangi',
      author: 'Andrea Hirata',
      totalCopies: 5,
      availableCopies: 2,
      rack: {
        code: 'CHT-01',
        name: 'Rak Chat Uji',
        location: 'Lantai 1 · Zona A',
      },
    });
    expect(JSON.stringify(byKeyword)).not.toContain('ChB01');
    expect(JSON.stringify(byKeyword)).not.toContain('qrCode');

    const byCategory = await searchBooksForChat({ category: 'Teknologi Chat' });
    expect(byCategory.map((item) => item.id)).toContain(emptyStockBookId);
    expect(byCategory[0]?.availableCopies).toBe(0);

    const availableOnlyTech = await searchBooksForChat({
      category: 'Teknologi Chat',
      availableOnly: true,
    });
    expect(availableOnlyTech).toHaveLength(0);

    const multiWordFallback = await searchBooksForChat({ query: 'Laskar luarangkasa' });
    expect(multiWordFallback.map((item) => item.id)).toContain(laskarBookId);

    const cappedLimit = await searchBooksForChat({ query: 'a', limit: 20 });
    expect(cappedLimit.length).toBeLessThanOrEqual(5);
  });

  it('returns book detail with copy breakdown, truncated synopsis, and null for unknown ID', async () => {
    const detail = await getBookDetailForChat(laskarBookId);
    expect(detail).not.toBeNull();
    expect(detail?.copies).toEqual({
      total: 5,
      available: 2,
      borrowed: 1,
      damaged: 1,
      lost: 1,
    });
    expect(detail?.synopsis?.length ?? 0).toBeLessThanOrEqual(500);
    expect(JSON.stringify(detail)).not.toContain('ChB01');

    const missing = await getBookDetailForChat('00000000-0000-4000-8000-000000000099');
    expect(missing).toBeNull();
  });

  it('lists categories with accurate book counts', async () => {
    const categories = await listCategoriesForChat();
    const fiksi = categories.find((c) => c.name === 'Fiksi Chat');
    const tech = categories.find((c) => c.name === 'Teknologi Chat');

    expect(fiksi).toMatchObject({ name: 'Fiksi Chat', bookCount: 1 });
    expect(tech).toMatchObject({ name: 'Teknologi Chat', bookCount: 1 });
  });

  it('computes schedule honoring operating hours, holidays, and APP_TIMEZONE', async () => {
    // 2026-12-21 is Monday; seedOperatingHours opens Mon-Sat (08:00-17:00), closes Sunday.
    await prisma.holiday.upsert({
      where: { date: dateStringToUtcDate('2026-12-22') },
      update: { name: 'Libur Pengujian Sastra' },
      create: {
        date: dateStringToUtcDate('2026-12-22'),
        name: 'Libur Pengujian Sastra',
      },
    });

    // Monday 2026-12-21 10:00 WIB (03:00 UTC) -> open now
    setClockForTesting(() => new Date('2026-12-21T03:00:00.000Z'));

    const schedule = await getScheduleForChat(7);
    expect(schedule.today).toBe('2026-12-21');
    expect(schedule.isOpenNow).toBe(true);
    expect(schedule.days).toHaveLength(7);

    const monday = schedule.days.find((d) => d.date === '2026-12-21');
    expect(monday).toMatchObject({ isOpen: true, holidayName: null });

    const tuesdayHoliday = schedule.days.find((d) => d.date === '2026-12-22');
    expect(tuesdayHoliday).toMatchObject({
      isOpen: false,
      openTime: null,
      closeTime: null,
      holidayName: 'Libur Pengujian Sastra',
    });

    const sundayClosed = schedule.days.find((d) => d.date === '2026-12-27');
    expect(sundayClosed).toMatchObject({
      isOpen: false,
      openTime: null,
      closeTime: null,
    });

    // On holiday Tuesday 10:00 WIB -> closed, nextOpenDate should be Wednesday 2026-12-23
    setClockForTesting(() => new Date('2026-12-22T03:00:00.000Z'));
    const holidaySchedule = await getScheduleForChat(3);
    expect(holidaySchedule.isOpenNow).toBe(false);
    expect(holidaySchedule.nextOpenDate).toBe('2026-12-23');
  });
});
