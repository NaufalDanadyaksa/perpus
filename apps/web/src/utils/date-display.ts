import {
  endOfMonthLocal,
  formatDateId,
  startOfMonthLocal,
  toLocalDateString,
  type DateString,
} from '@perpus/shared';

export const APP_DISPLAY_TIMEZONE = 'Asia/Jakarta';

export function todayJakarta(): DateString {
  return toLocalDateString(new Date(), APP_DISPLAY_TIMEZONE);
}

export function currentMonthRangeJakarta(): { from: DateString; to: DateString } {
  const today = todayJakarta();
  return {
    from: startOfMonthLocal(today),
    to: endOfMonthLocal(today),
  };
}

export function isoToLocalDateId(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) {
    return '—';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    return formatDateId(isoOrDate);
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return formatDateId(toLocalDateString(parsed, APP_DISPLAY_TIMEZONE));
}

export function formatDateTimeId(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const datePart = formatDateId(toLocalDateString(parsed, APP_DISPLAY_TIMEZONE));
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_DISPLAY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(parsed)
    .replace('.', ':');
  return `${datePart}, ${timePart} WIB`;
}

export function formatRelativeTimeId(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const diffSeconds = Math.floor((Date.now() - parsed.getTime()) / 1000);
  if (diffSeconds < 60) {
    return 'Baru saja';
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${String(diffMinutes)} menit lalu`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${String(diffHours)} jam lalu`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${String(diffDays)} hari lalu`;
  }
  return isoToLocalDateId(isoString);
}
