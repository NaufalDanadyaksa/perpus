export type DateString = string;

const DATE_STRING_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export function isDateString(value: string): boolean {
  if (!DATE_STRING_REGEX.test(value)) {
    return false;
  }
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function toLocalDateString(instant: Date, timeZone: string): DateString {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(instant);
}

export function dateStringToUtcDate(date: DateString): Date {
  if (!isDateString(date)) {
    throw new RangeError(`Tanggal tidak valid: ${date}`);
  }
  return new Date(`${date}T00:00:00.000Z`);
}

export function utcDateToDateString(date: Date): DateString {
  return date.toISOString().slice(0, 10);
}

export function addCalendarDays(date: DateString, days: number): DateString {
  if (!Number.isInteger(days)) {
    throw new RangeError('Jumlah hari harus berupa bilangan bulat');
  }
  const utc = dateStringToUtcDate(date);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utcDateToDateString(utc);
}

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export function getDayOfWeek(date: DateString): DayOfWeek {
  return dateStringToUtcDate(date).getUTCDay() as DayOfWeek;
}

export function compareDateStrings(a: DateString, b: DateString): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function diffCalendarDays(from: DateString, to: DateString): number {
  const fromMs = dateStringToUtcDate(from).getTime();
  const toMs = dateStringToUtcDate(to).getTime();
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

export function startOfMonthLocal(date: DateString): DateString {
  if (!isDateString(date)) {
    throw new RangeError(`Tanggal tidak valid: ${date}`);
  }
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonthLocal(date: DateString): DateString {
  if (!isDateString(date)) {
    throw new RangeError(`Tanggal tidak valid: ${date}`);
  }
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0));
  return utcDateToDateString(lastDay);
}
