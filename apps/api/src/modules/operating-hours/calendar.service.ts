import {
  addCalendarDays,
  buildOperatingCalendar,
  dateStringToUtcDate,
  utcDateToDateString,
  type DateString,
  type OperatingCalendar,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { todayLocal } from '../../lib/clock.js';
import type { Db } from '../../lib/db-types.js';

export interface OperatingCalendarRange {
  from?: DateString;
  to?: DateString;
}

const DEFAULT_LOOKBACK_DAYS = 366;
const DEFAULT_LOOKAHEAD_DAYS = 400;

export async function getOperatingCalendar(
  db: Db = prisma,
  range: OperatingCalendarRange = {},
): Promise<OperatingCalendar> {
  const today = todayLocal();
  const from = range.from ?? addCalendarDays(today, -DEFAULT_LOOKBACK_DAYS);
  const to = range.to ?? addCalendarDays(today, DEFAULT_LOOKAHEAD_DAYS);

  const [hours, holidays] = await Promise.all([
    db.operatingHour.findMany({
      select: {
        dayOfWeek: true,
        isOpen: true,
      },
    }),
    db.holiday.findMany({
      where: {
        date: {
          gte: dateStringToUtcDate(from),
          lte: dateStringToUtcDate(to),
        },
      },
      select: {
        date: true,
      },
    }),
  ]);

  const holidayDates = holidays.map((item) => utcDateToDateString(item.date));
  return buildOperatingCalendar(hours, holidayDates);
}
