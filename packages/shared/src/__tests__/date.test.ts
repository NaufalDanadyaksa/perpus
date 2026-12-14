import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  compareDateStrings,
  dateStringToUtcDate,
  diffCalendarDays,
  endOfMonthLocal,
  getDayOfWeek,
  isDateString,
  startOfMonthLocal,
  toLocalDateString,
  utcDateToDateString,
} from '../utils/date.js';

describe('date utilities', () => {
  it('converts UTC instants to local Asia/Jakarta DateString accurately', () => {
    expect(toLocalDateString(new Date('2026-12-14T17:30:00Z'), 'Asia/Jakarta')).toBe('2026-12-15');
    expect(toLocalDateString(new Date('2026-12-14T16:59:59Z'), 'Asia/Jakarta')).toBe('2026-12-14');
  });

  it('adds calendar days across year and leap-year boundaries', () => {
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addCalendarDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('computes day of week in UTC without local shift', () => {
    expect(getDayOfWeek('2026-12-13')).toBe(0); // Minggu
    expect(getDayOfWeek('2026-12-14')).toBe(1); // Senin
  });

  it('validates DateString format and calendar validity', () => {
    expect(isDateString('2026-12-14')).toBe(true);
    expect(isDateString('2028-02-29')).toBe(true);
    expect(isDateString('2026-02-30')).toBe(false);
    expect(isDateString('2026-02-29')).toBe(false);
    expect(isDateString('2026-13-01')).toBe(false);
    expect(isDateString('14-12-2026')).toBe(false);
  });

  it('round-trips UTC Date and computes month boundaries and diffs', () => {
    const utc = dateStringToUtcDate('2026-12-14');
    expect(utcDateToDateString(utc)).toBe('2026-12-14');
    expect(compareDateStrings('2026-12-14', '2026-12-15')).toBe(-1);
    expect(compareDateStrings('2026-12-14', '2026-12-14')).toBe(0);
    expect(compareDateStrings('2026-12-15', '2026-12-14')).toBe(1);
    expect(diffCalendarDays('2026-12-14', '2026-12-21')).toBe(7);
    expect(startOfMonthLocal('2026-12-14')).toBe('2026-12-01');
    expect(endOfMonthLocal('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonthLocal('2028-02-10')).toBe('2028-02-29');
  });
});
