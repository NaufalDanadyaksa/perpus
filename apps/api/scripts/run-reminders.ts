import 'dotenv/config';
import { dateStringSchema, type DateString } from '@perpus/shared';
import { prisma } from '../src/config/prisma.js';
import { runDailyReminders } from '../src/jobs/daily-reminders.js';

function parseDateArg(argv: string[]): DateString | undefined {
  const flag = argv.find((arg) => arg.startsWith('--date='));
  if (!flag) {
    return undefined;
  }

  const rawDate = flag.slice('--date='.length).trim();
  const parsed = dateStringSchema.safeParse(rawDate);
  if (!parsed.success) {
    throw new Error(`Argumen --date tidak valid ("${rawDate}"). Gunakan format YYYY-MM-DD.`);
  }
  return parsed.data;
}

async function main(): Promise<void> {
  const dateArg = parseDateArg(process.argv.slice(2));
  const summary = await runDailyReminders(dateArg);
  console.log('Ringkasan cron pengingat harian:', JSON.stringify(summary, null, 2));
}

main()
  .catch((err: unknown) => {
    console.error('Gagal menjalankan job:reminders:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
