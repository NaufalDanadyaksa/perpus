import { toLocalDateString, type DateString } from '@perpus/shared';
import { env } from '../config/env.js';

type ClockProvider = () => Date;

const defaultClock: ClockProvider = () => new Date();
let currentClock: ClockProvider = defaultClock;

export function now(): Date {
  return currentClock();
}

export function todayLocal(): DateString {
  return toLocalDateString(now(), env.APP_TIMEZONE);
}

export function setClockForTesting(fn: ClockProvider): void {
  currentClock = fn;
}

export function resetClock(): void {
  currentClock = defaultClock;
}
