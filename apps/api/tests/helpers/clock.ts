import type { DateString } from '@perpus/shared';
import { resetClock, setClockForTesting } from '../../src/lib/clock.js';

export function freezeDate(date: DateString, timeWib = '10:00:00'): void {
  const fixedInstant = new Date(`${date}T${timeWib}+07:00`);
  if (Number.isNaN(fixedInstant.getTime())) {
    throw new Error(`Tanggal/jam mock tidak valid: ${date} ${timeWib}`);
  }
  setClockForTesting(() => new Date(fixedInstant.getTime()));
}

export function freezeTime(instant: Date | string): void {
  const fixedInstant = typeof instant === 'string' ? new Date(instant) : instant;
  if (Number.isNaN(fixedInstant.getTime())) {
    throw new Error(`Timestamp mock tidak valid: ${String(instant)}`);
  }
  setClockForTesting(() => new Date(fixedInstant.getTime()));
}

export function unfreezeClock(): void {
  resetClock();
}
