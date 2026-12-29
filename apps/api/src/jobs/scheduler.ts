import cron, { type ScheduledTask } from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { runDailyReminders } from './daily-reminders.js';

let scheduledTask: ScheduledTask | null = null;
let isRunning = false;

export function startScheduler(): () => void {
  if (scheduledTask) {
    return stopScheduler;
  }

  scheduledTask = cron.schedule(
    env.CRON_SCHEDULE,
    () => {
      if (isRunning) {
        logger.warn('Cron pengingat harian masih berjalan, melewati jadwal kali ini');
        return;
      }

      isRunning = true;
      void runDailyReminders()
        .catch((err: unknown) => {
          logger.error({ err }, 'Gagal menjalankan cron pengingat harian');
        })
        .finally(() => {
          isRunning = false;
        });
    },
    {
      timezone: env.APP_TIMEZONE,
    },
  );

  logger.info(
    { schedule: env.CRON_SCHEDULE, timezone: env.APP_TIMEZONE },
    'Scheduler pengingat harian diaktifkan',
  );

  return stopScheduler;
}

export function stopScheduler(): void {
  if (scheduledTask) {
    void scheduledTask.stop();
    scheduledTask = null;
    logger.info('Scheduler pengingat harian dihentikan');
  }
}
