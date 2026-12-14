import { isDateString, utcDateToDateString, type DateString } from './date.js';

const ID_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const ID_NUMBER_FORMATTER = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = ID_NUMBER_FORMATTER.format(Math.abs(rounded));
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatDateId(input: DateString | Date): string {
  const dateStr = input instanceof Date ? utcDateToDateString(input) : input;
  if (!isDateString(dateStr)) {
    throw new RangeError(`Tanggal tidak valid: ${dateStr}`);
  }
  const year = dateStr.slice(0, 4);
  const monthIdx = Number(dateStr.slice(5, 7)) - 1;
  const day = Number(dateStr.slice(8, 10));
  const monthLabel = ID_SHORT_MONTHS[monthIdx];
  if (!monthLabel) {
    throw new RangeError(`Bulan tidak valid pada tanggal: ${dateStr}`);
  }
  return `${String(day)} ${monthLabel} ${year}`;
}

export function buildDocumentNumber(prefix: 'LN' | 'RC', date: DateString, seq: number): string {
  if (!isDateString(date)) {
    throw new RangeError(`Tanggal tidak valid: ${date}`);
  }
  if (!Number.isInteger(seq) || seq < 1) {
    throw new RangeError('Nomor urut dokumen harus berupa bilangan bulat >= 1');
  }
  const compactDate = date.replace(/-/g, '');
  const paddedSeq = String(seq).padStart(4, '0');
  return `${prefix}-${compactDate}-${paddedSeq}`;
}
