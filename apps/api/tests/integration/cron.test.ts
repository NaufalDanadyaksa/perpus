import { describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { runDailyReminders } from '../../src/jobs/daily-reminders.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

describe('Daily Reminders Cron idempotency & operating-day rules', () => {
  it('runs idempotently (2nd run adds 0 duplicates) with exact referenceKey format', async () => {
    const { user: member } = await createMember();
    const { copies: cToday } = await createBookWithCopies(1, { title: 'Jatuh Tempo Hari Ini' });
    const { copies: cTomorrow } = await createBookWithCopies(1, { title: 'Jatuh Tempo Besok' });
    const { copies: cOverdue } = await createBookWithCopies(1, { title: 'Sudah Terlambat' });
    if (!cToday[0] || !cTomorrow[0] || !cOverdue[0]) throw new Error('Copies tidak tersedia');

    const today = '2026-12-15'; // Selasa (hari buka)
    const loanToday = await createLoan({
      memberId: member.id,
      bookCopyId: cToday[0].id,
      dueDate: '2026-12-15',
    });
    const loanTomorrow = await createLoan({
      memberId: member.id,
      bookCopyId: cTomorrow[0].id,
      dueDate: '2026-12-16',
    });
    const loanOverdue = await createLoan({
      memberId: member.id,
      bookCopyId: cOverdue[0].id,
      dueDate: '2026-12-12',
    });

    // Run pertama → 2 DUE_REMINDER + 1 OVERDUE_ALERT
    const first = await runDailyReminders(today);
    expect(first.dueReminders).toBe(2);
    expect(first.overdueAlerts).toBe(1);
    expect(first.skippedDuplicates).toBe(0);
    expect(first.isOperationalDay).toBe(true);

    // Verifikasi format referenceKey
    const keys = await prisma.notification.findMany({
      where: { userId: member.id },
      select: { referenceKey: true },
    });
    const keySet = new Set(keys.map((k) => k.referenceKey));
    expect(keySet.has(`DUE_REMINDER:${loanToday.id}:2026-12-15`)).toBe(true);
    expect(keySet.has(`DUE_REMINDER:${loanTomorrow.id}:2026-12-15`)).toBe(true);
    expect(keySet.has(`OVERDUE_ALERT:${loanOverdue.id}:2026-12-15`)).toBe(true);

    // Run kedua di hari yang sama → 0 notifikasi baru (idempoten)
    const second = await runDailyReminders(today);
    expect(second.dueReminders).toBe(0);
    expect(second.overdueAlerts).toBe(0);
    expect(second.skippedDuplicates).toBe(3);

    const totalNotifs = await prisma.notification.count({ where: { userId: member.id } });
    expect(totalNotifs).toBe(3);
  });

  it('skips OVERDUE_ALERT on closed Sunday while still sending DUE_REMINDER', async () => {
    const { user: member } = await createMember();
    const { copies: cTomorrow } = await createBookWithCopies(1, { title: 'Jatuh Tempo Senin' });
    const { copies: cOverdue } = await createBookWithCopies(1, { title: 'Terlambat Di Minggu' });
    if (!cTomorrow[0] || !cOverdue[0]) throw new Error('Copies tidak tersedia');

    // Minggu 2026-12-13 (tutup)
    await createLoan({
      memberId: member.id,
      bookCopyId: cTomorrow[0].id,
      dueDate: '2026-12-14',
    });
    await createLoan({
      memberId: member.id,
      bookCopyId: cOverdue[0].id,
      dueDate: '2026-12-10',
    });

    const result = await runDailyReminders('2026-12-13');
    expect(result.isOperationalDay).toBe(false);
    expect(result.dueReminders).toBeGreaterThanOrEqual(1);
    expect(result.overdueAlerts).toBe(0);

    const sundayOverdueCount = await prisma.notification.count({
      where: {
        userId: member.id,
        type: 'OVERDUE_ALERT',
      },
    });
    expect(sundayOverdueCount).toBe(0);
  });
});
