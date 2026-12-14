import {
  addCalendarDays,
  compareDateStrings,
  getDayOfWeek,
  toLocalDateString,
  type DateString,
  type DayOfWeek,
} from './date.js';

const MAX_SCAN_DAYS = 366;
const MAX_OVERDUE_SCAN_DAYS = 3660;

export class NoOperationalDayError extends Error {
  readonly code = 'NO_OPERATIONAL_DAY' as const;

  constructor(message = 'Tidak ditemukan hari operasional yang buka dalam 366 hari ke depan') {
    super(message);
    this.name = 'NoOperationalDayError';
  }
}

export interface OperatingHourInput {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export interface HolidayInput {
  date: DateString;
  name: string;
}

export interface OperatingCalendar {
  openDays: ReadonlySet<number>;
  holidays: ReadonlySet<DateString>;
}

export function buildOperatingCalendar(
  hours: ReadonlyArray<Pick<OperatingHourInput, 'dayOfWeek' | 'isOpen'>>,
  holidayDates: ReadonlyArray<DateString>,
): OperatingCalendar {
  const openDays = new Set<number>();
  for (const hour of hours) {
    if (hour.isOpen) {
      openDays.add(hour.dayOfWeek);
    }
  }
  return {
    openDays,
    holidays: new Set<DateString>(holidayDates),
  };
}

export function isOperationalDay(date: DateString, calendar: OperatingCalendar): boolean {
  return calendar.openDays.has(getDayOfWeek(date)) && !calendar.holidays.has(date);
}

export function nextOperationalDay(date: DateString, calendar: OperatingCalendar): DateString {
  let cursor = date;
  for (let i = 0; i < MAX_SCAN_DAYS; i += 1) {
    if (isOperationalDay(cursor, calendar)) {
      return cursor;
    }
    cursor = addCalendarDays(cursor, 1);
  }
  throw new NoOperationalDayError();
}

export function addOperationalDays(
  start: DateString,
  days: number,
  calendar: OperatingCalendar,
): DateString {
  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError('Durasi hari harus berupa bilangan bulat >= 0');
  }
  const candidate = addCalendarDays(start, days);
  return nextOperationalDay(candidate, calendar);
}

export function countOverdueOperationalDays(
  dueDate: DateString,
  until: DateString,
  calendar: OperatingCalendar,
): number {
  if (compareDateStrings(until, dueDate) <= 0) {
    return 0;
  }

  let count = 0;
  let cursor = addCalendarDays(dueDate, 1);
  let steps = 0;

  while (compareDateStrings(cursor, until) <= 0 && steps < MAX_OVERDUE_SCAN_DAYS) {
    if (isOperationalDay(cursor, calendar)) {
      count += 1;
    }
    cursor = addCalendarDays(cursor, 1);
    steps += 1;
  }

  return count;
}

export interface OperatingStatusToday {
  date: DateString;
  dayOfWeek: DayOfWeek;
  isOpen: boolean;
  openTime: string | null;
  closeTime: string | null;
  holidayName?: string;
}

export interface OperatingStatusResult {
  isOpenNow: boolean;
  today: OperatingStatusToday;
  nextOpenDate: DateString | null;
}

function toLocalTimeHHmm(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

export function getOperatingStatus(
  instant: Date,
  timeZone: string,
  hours: ReadonlyArray<OperatingHourInput>,
  holidays: ReadonlyArray<HolidayInput>,
): OperatingStatusResult {
  const todayDate = toLocalDateString(instant, timeZone);
  const dayOfWeek = getDayOfWeek(todayDate);
  const nowTime = toLocalTimeHHmm(instant, timeZone);

  const todayHour = hours.find((h) => h.dayOfWeek === dayOfWeek);
  const todayHoliday = holidays.find((h) => h.date === todayDate);
  const calendar = buildOperatingCalendar(
    hours,
    holidays.map((h) => h.date),
  );

  const scheduledOpen = Boolean(todayHour?.isOpen) && !todayHoliday;
  const openTime = scheduledOpen && todayHour ? todayHour.openTime : null;
  const closeTime = scheduledOpen && todayHour ? todayHour.closeTime : null;

  const isOpenNow =
    scheduledOpen &&
    openTime !== null &&
    closeTime !== null &&
    nowTime >= openTime &&
    nowTime < closeTime;

  let nextOpenDate: DateString | null = null;
  try {
    if (isOpenNow || (scheduledOpen && openTime !== null && nowTime < openTime)) {
      nextOpenDate = todayDate;
    } else {
      nextOpenDate = nextOperationalDay(addCalendarDays(todayDate, 1), calendar);
    }
  } catch (err) {
    if (err instanceof NoOperationalDayError) {
      nextOpenDate = null;
    } else {
      throw err;
    }
  }

  const today: OperatingStatusToday = {
    date: todayDate,
    dayOfWeek,
    isOpen: scheduledOpen,
    openTime,
    closeTime,
    ...(todayHoliday ? { holidayName: todayHoliday.name } : {}),
  };

  return {
    isOpenNow,
    today,
    nextOpenDate,
  };
}
