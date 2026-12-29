import {
  addCalendarDays,
  calculateLateFine,
  countOverdueOperationalDays,
  dateStringToUtcDate,
  formatDateId,
  formatRupiah,
  isOperationalDay,
  utcDateToDateString,
  type DateString,
} from '@perpus/shared';
import { prisma } from '../config/prisma.js';
import { todayLocal } from '../lib/clock.js';
import { logger } from '../lib/logger.js';
import {
  notifyMany,
  type CreateNotificationInput,
} from '../modules/notifications/notification.service.js';
import { getOperatingCalendar } from '../modules/operating-hours/calendar.service.js';
import { getSettings } from '../modules/settings/settings.service.js';

export interface DailyRemindersSummary {
  date: DateString;
  dueReminders: number;
  overdueAlerts: number;
  skippedDuplicates: number;
  isOperationalDay: boolean;
}

export async function runDailyReminders(
  today: DateString = todayLocal(),
): Promise<DailyRemindersSummary> {
  const [settings, calendar] = await Promise.all([
    getSettings(prisma),
    getOperatingCalendar(prisma),
  ]);

  const tomorrow = addCalendarDays(today, 1);
  const todayUtc = dateStringToUtcDate(today);
  const tomorrowUtc = dateStringToUtcDate(tomorrow);

  // 1. Pengingat jatuh tempo (hari ini & besok)
  const dueLoans = await prisma.loan.findMany({
    where: {
      status: 'BORROWED',
      dueDate: { in: [todayUtc, tomorrowUtc] },
    },
    select: {
      id: true,
      memberId: true,
      dueDate: true,
      bookCopy: {
        select: {
          book: { select: { title: true } },
        },
      },
    },
  });

  const dueNotifications: CreateNotificationInput[] = dueLoans.map((loan) => {
    const dueDateStr = utcDateToDateString(loan.dueDate);
    const whenLabel = dueDateStr === today ? 'hari ini' : 'besok';
    const title = loan.bookCopy.book.title;

    return {
      userId: loan.memberId,
      type: 'DUE_REMINDER',
      title: 'Pengingat jatuh tempo',
      message: `Buku "${title}" jatuh tempo ${whenLabel}, ${formatDateId(dueDateStr)}.`,
      referenceKey: `DUE_REMINDER:${loan.id}:${today}`,
      metadata: {
        loanId: loan.id,
        dueDate: dueDateStr,
      },
    };
  });

  const dueReminders = await notifyMany(prisma, dueNotifications);

  // 2. Peringatan keterlambatan (hanya pada hari operasional buka)
  const operationalToday = isOperationalDay(today, calendar);
  let overdueNotifications: CreateNotificationInput[] = [];
  let overdueAlerts = 0;

  if (operationalToday) {
    const overdueLoans = await prisma.loan.findMany({
      where: {
        status: 'BORROWED',
        dueDate: { lt: todayUtc },
      },
      select: {
        id: true,
        memberId: true,
        dueDate: true,
        bookCopy: {
          select: {
            book: { select: { title: true } },
          },
        },
      },
    });

    overdueNotifications = overdueLoans.map((loan) => {
      const dueDateStr = utcDateToDateString(loan.dueDate);
      const overdueDays = countOverdueOperationalDays(dueDateStr, today, calendar);
      const estimatedFine = calculateLateFine(overdueDays, settings.lateFinePerDay);
      const title = loan.bookCopy.book.title;

      return {
        userId: loan.memberId,
        type: 'OVERDUE_ALERT',
        title: 'Peringatan keterlambatan',
        message: `Buku "${title}" terlambat ${String(overdueDays)} hari operasional (estimasi denda ${formatRupiah(estimatedFine)}). Segera kembalikan ke perpustakaan.`,
        referenceKey: `OVERDUE_ALERT:${loan.id}:${today}`,
        metadata: {
          loanId: loan.id,
          dueDate: dueDateStr,
          overdueDays,
          estimatedFine,
        },
      };
    });

    overdueAlerts = await notifyMany(prisma, overdueNotifications);
  }

  const skippedDuplicates =
    dueNotifications.length - dueReminders + (overdueNotifications.length - overdueAlerts);

  const summary: DailyRemindersSummary = {
    date: today,
    dueReminders,
    overdueAlerts,
    skippedDuplicates,
    isOperationalDay: operationalToday,
  };

  logger.info(summary, 'Cron pengingat harian selesai dijalankan');
  return summary;
}
