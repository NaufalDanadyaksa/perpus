import {
  addCalendarDays,
  dateStringToUtcDate,
  getOperatingStatus,
  utcDateToDateString,
  type DayOfWeek,
  type HolidayDto,
  type OperatingHourDto,
  type OperatingStatusDto,
  type UpdateOperatingHoursInput,
} from '@perpus/shared';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import type { OperatingHour, Prisma } from '../../generated/prisma/client.js';
import { now, todayLocal } from '../../lib/clock.js';

const UPCOMING_HOLIDAYS_LIMIT = 10;
const STATUS_HOLIDAY_WINDOW_DAYS = 366;

function displayDayOrder(dayOfWeek: number): number {
  // Senin (1) = 0, ..., Sabtu (6) = 5, Minggu (0) = 6
  return (dayOfWeek + 6) % 7;
}

function toOperatingHourDto(row: OperatingHour): OperatingHourDto {
  return {
    id: String(row.id),
    dayOfWeek: row.dayOfWeek as DayOfWeek,
    isOpen: row.isOpen,
    openTime: row.openTime,
    closeTime: row.closeTime,
  };
}

function sortHoursMonToSun(rows: OperatingHour[]): OperatingHourDto[] {
  return [...rows]
    .sort((a, b) => displayDayOrder(a.dayOfWeek) - displayDayOrder(b.dayOfWeek))
    .map(toOperatingHourDto);
}

export interface OperatingHoursSummary {
  hours: OperatingHourDto[];
  status: OperatingStatusDto;
  upcomingHolidays: HolidayDto[];
}

export async function getOperatingHoursSummary(): Promise<OperatingHoursSummary> {
  const currentNow = now();
  const today = todayLocal();
  const windowEnd = addCalendarDays(today, STATUS_HOLIDAY_WINDOW_DAYS);

  const [hourRows, holidayRows] = await Promise.all([
    prisma.operatingHour.findMany(),
    prisma.holiday.findMany({
      where: {
        date: {
          gte: dateStringToUtcDate(today),
          lte: dateStringToUtcDate(windowEnd),
        },
      },
      orderBy: { date: 'asc' },
    }),
  ]);

  const hours = sortHoursMonToSun(hourRows);
  const holidayDtos: HolidayDto[] = holidayRows.map((row) => ({
    id: row.id,
    date: utcDateToDateString(row.date),
    name: row.name,
    description: row.description,
  }));

  const status = getOperatingStatus(
    currentNow,
    env.APP_TIMEZONE,
    hours,
    holidayDtos.map((item) => ({ date: item.date, name: item.name })),
  );

  return {
    hours,
    status,
    upcomingHolidays: holidayDtos.slice(0, UPCOMING_HOLIDAYS_LIMIT),
  };
}

export async function updateOperatingHours(
  actorId: string,
  input: UpdateOperatingHoursInput,
  ip: string | null,
): Promise<OperatingHourDto[]> {
  const ops: Array<Prisma.PrismaPromise<unknown>> = input.hours.map((item) =>
    prisma.operatingHour.upsert({
      where: { dayOfWeek: item.dayOfWeek },
      update: {
        isOpen: item.isOpen,
        openTime: item.openTime,
        closeTime: item.closeTime,
      },
      create: {
        dayOfWeek: item.dayOfWeek,
        isOpen: item.isOpen,
        openTime: item.openTime,
        closeTime: item.closeTime,
      },
    }),
  );

  ops.push(
    prisma.auditLog.create({
      data: {
        actorId,
        action: 'OPERATING_HOURS_UPDATE',
        entityType: 'OperatingHour',
        entityId: null,
        metadata: { hours: input.hours },
        ipAddress: ip,
      },
    }),
  );

  await prisma.$transaction(ops);

  const updated = await prisma.operatingHour.findMany();
  return sortHoursMonToSun(updated);
}
