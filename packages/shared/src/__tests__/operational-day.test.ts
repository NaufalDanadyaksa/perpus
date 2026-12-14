import { describe, expect, it } from 'vitest';
import {
  NoOperationalDayError,
  addOperationalDays,
  buildOperatingCalendar,
  countOverdueOperationalDays,
  getOperatingStatus,
  type HolidayInput,
  type OperatingHourInput,
} from '../utils/operational-day.js';

const STANDARD_HOURS: OperatingHourInput[] = [
  { dayOfWeek: 0, isOpen: false, openTime: '00:00', closeTime: '00:00' },
  { dayOfWeek: 1, isOpen: true, openTime: '08:00', closeTime: '17:00' },
  { dayOfWeek: 2, isOpen: true, openTime: '08:00', closeTime: '17:00' },
  { dayOfWeek: 3, isOpen: true, openTime: '08:00', closeTime: '17:00' },
  { dayOfWeek: 4, isOpen: true, openTime: '08:00', closeTime: '17:00' },
  { dayOfWeek: 5, isOpen: true, openTime: '08:00', closeTime: '17:00' },
  { dayOfWeek: 6, isOpen: true, openTime: '08:00', closeTime: '17:00' },
];

const HOLIDAYS: HolidayInput[] = [{ date: '2026-12-25', name: 'Hari Raya Natal' }];

describe('operational-day utilities', () => {
  const calendar = buildOperatingCalendar(STANDARD_HOURS, ['2026-12-25']);

  it('shifts due date forward when landing on Sunday', () => {
    expect(addOperationalDays('2026-12-06', 7, calendar)).toBe('2026-12-14');
  });

  it('shifts due date forward when landing on a holiday', () => {
    expect(addOperationalDays('2026-12-18', 7, calendar)).toBe('2026-12-26');
  });

  it('shifts past consecutive holidays and Sunday', () => {
    const extendedCal = buildOperatingCalendar(STANDARD_HOURS, ['2026-12-25', '2026-12-26']);
    // 25 (Fri holiday), 26 (Sat holiday), 27 (Sun closed) -> Mon 28 Dec
    expect(addOperationalDays('2026-12-18', 7, extendedCal)).toBe('2026-12-28');
  });

  it('counts overdue operational days excluding holidays (PRD 11.4)', () => {
    // due 23 Dec (Wed), until 26 Dec (Sat): 24 open, 25 holiday, 26 open => 2
    expect(countOverdueOperationalDays('2026-12-23', '2026-12-26', calendar)).toBe(2);
    expect(countOverdueOperationalDays('2026-12-23', '2026-12-23', calendar)).toBe(0);
    expect(countOverdueOperationalDays('2026-12-25', '2026-12-23', calendar)).toBe(0);
  });

  it('throws NoOperationalDayError when no day is open', () => {
    const allClosed = STANDARD_HOURS.map((h) => ({ ...h, isOpen: false }));
    const emptyCal = buildOperatingCalendar(allClosed, []);
    expect(() => addOperationalDays('2026-12-14', 7, emptyCal)).toThrow(NoOperationalDayError);
  });

  it('evaluates getOperatingStatus in Asia/Jakarta accurately', () => {
    // Mon 2026-12-14 07:59 WIB = 00:59 UTC -> closed
    const beforeOpen = getOperatingStatus(
      new Date('2026-12-14T00:59:00Z'),
      'Asia/Jakarta',
      STANDARD_HOURS,
      HOLIDAYS,
    );
    expect(beforeOpen.isOpenNow).toBe(false);
    expect(beforeOpen.nextOpenDate).toBe('2026-12-14');

    // Mon 2026-12-14 08:00 WIB = 01:00 UTC -> open
    const atOpen = getOperatingStatus(
      new Date('2026-12-14T01:00:00Z'),
      'Asia/Jakarta',
      STANDARD_HOURS,
      HOLIDAYS,
    );
    expect(atOpen.isOpenNow).toBe(true);

    // Mon 2026-12-14 17:00 WIB = 10:00 UTC -> closed
    const atClose = getOperatingStatus(
      new Date('2026-12-14T10:00:00Z'),
      'Asia/Jakarta',
      STANDARD_HOURS,
      HOLIDAYS,
    );
    expect(atClose.isOpenNow).toBe(false);
    expect(atClose.nextOpenDate).toBe('2026-12-15');

    // Fri 2026-12-25 10:00 WIB = 03:00 UTC -> holiday closed with holidayName
    const onHoliday = getOperatingStatus(
      new Date('2026-12-25T03:00:00Z'),
      'Asia/Jakarta',
      STANDARD_HOURS,
      HOLIDAYS,
    );
    expect(onHoliday.isOpenNow).toBe(false);
    expect(onHoliday.today.isOpen).toBe(false);
    expect(onHoliday.today.holidayName).toBe('Hari Raya Natal');
    expect(onHoliday.nextOpenDate).toBe('2026-12-26');
  });
});
