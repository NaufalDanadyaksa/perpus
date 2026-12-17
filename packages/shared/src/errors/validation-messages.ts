import { z } from 'zod';

const FRIENDLY_FALLBACK_MESSAGE = 'Isian belum sesuai, mohon periksa kembali';

function isMissingInput(input: unknown): boolean {
  if (input === undefined || input === null) {
    return true;
  }
  return typeof input === 'string' && input.trim().length === 0;
}

function formatInvalidType(expected: string, input: unknown): string {
  if (expected === 'int') {
    if (isMissingInput(input) || (typeof input === 'number' && Number.isNaN(input))) {
      return 'Mohon masukkan angka bulat yang benar';
    }
    return 'Mohon masukkan angka bulat tanpa koma atau desimal';
  }

  if (expected === 'number' || expected === 'float' || expected === 'bigint') {
    return 'Mohon masukkan angka yang benar';
  }

  if (isMissingInput(input)) {
    return 'Bagian ini wajib diisi';
  }

  switch (expected) {
    case 'string':
      return 'Mohon isi dengan teks yang benar';
    case 'boolean':
      return 'Pilihan tidak sesuai';
    case 'array':
      return 'Daftar pilihan tidak sesuai';
    case 'date':
      return 'Format tanggal belum sesuai';
    case 'object':
      return 'Format data belum sesuai';
    default:
      return FRIENDLY_FALLBACK_MESSAGE;
  }
}

function formatTooSmall(
  origin: string | undefined,
  minimum: number | bigint,
  inclusive: boolean,
): string {
  const minVal = typeof minimum === 'bigint' ? minimum.toString() : String(minimum);
  if (origin === 'string') {
    if (minimum === 1 || minimum === 1n) {
      return 'Bagian ini wajib diisi';
    }
    return `Minimal ${minVal} karakter`;
  }
  if (origin === 'array' || origin === 'set') {
    return `Pilih minimal ${minVal} data`;
  }
  if (origin === 'number' || origin === 'int' || origin === 'bigint') {
    return inclusive
      ? `Nilai minimal adalah ${minVal}`
      : `Nilai harus lebih besar dari ${minVal}`;
  }
  return FRIENDLY_FALLBACK_MESSAGE;
}

function formatTooBig(
  origin: string | undefined,
  maximum: number | bigint,
  inclusive: boolean,
): string {
  const maxVal = typeof maximum === 'bigint' ? maximum.toString() : String(maximum);
  if (origin === 'string') {
    return `Maksimal ${maxVal} karakter`;
  }
  if (origin === 'array' || origin === 'set') {
    return `Maksimal ${maxVal} data yang dapat dipilih`;
  }
  if (origin === 'number' || origin === 'int' || origin === 'bigint') {
    return inclusive
      ? `Nilai maksimal adalah ${maxVal}`
      : `Nilai harus lebih kecil dari ${maxVal}`;
  }
  return FRIENDLY_FALLBACK_MESSAGE;
}

function formatInvalidFormat(format: string | undefined): string {
  switch (format) {
    case 'email':
      return 'Format alamat email belum benar (contoh: nama@email.com)';
    case 'uuid':
    case 'guid':
      return 'Pilihan data tidak valid';
    case 'url':
      return 'Format tautan tidak valid';
    case 'date':
    case 'datetime':
      return 'Format tanggal belum sesuai';
    case 'time':
      return 'Format waktu belum sesuai';
    default:
      return 'Format isian belum sesuai';
  }
}

export const friendlyIndonesianErrorMap: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case 'invalid_type':
      return formatInvalidType(issue.expected, issue.input);
    case 'too_small':
      return formatTooSmall(issue.origin, issue.minimum, Boolean(issue.inclusive));
    case 'too_big':
      return formatTooBig(issue.origin, issue.maximum, Boolean(issue.inclusive));
    case 'invalid_format':
      return formatInvalidFormat(issue.format);
    case 'invalid_value':
      return 'Pilihan yang dipilih tidak tersedia';
    case 'not_multiple_of':
      return 'Mohon masukkan angka bulat tanpa koma atau desimal';
    case 'unrecognized_keys':
      return 'Terdapat data tambahan yang tidak dikenali sistem';
    case 'invalid_union':
      return 'Pilihan atau format isian belum sesuai';
    case 'custom':
      return FRIENDLY_FALLBACK_MESSAGE;
    default:
      return FRIENDLY_FALLBACK_MESSAGE;
  }
};

let localeConfigured = false;

export function configureZodLocale(): void {
  if (localeConfigured) {
    return;
  }
  z.config({ localeError: friendlyIndonesianErrorMap });
  localeConfigured = true;
}

export function humanizeValidationMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (trimmed.length === 0) {
    return FRIENDLY_FALLBACK_MESSAGE;
  }

  if (/^format uuid tidak valid$/i.test(trimmed) || /^invalid uuid$/i.test(trimmed)) {
    return 'Pilihan data tidak valid';
  }

  if (/^invalid email/i.test(trimmed)) {
    return 'Format alamat email belum benar (contoh: nama@email.com)';
  }

  if (/unrecognized key|kunci tidak dikenali/i.test(trimmed)) {
    return 'Terdapat data tambahan yang tidak dikenali sistem';
  }

  if (/invalid option|pilihan tidak valid:\s*diharapkan/i.test(trimmed)) {
    return 'Pilihan yang dipilih tidak tersedia';
  }

  const tooSmallString = /too small:\s*expected string to have >=(\d+)/i.exec(trimmed);
  if (tooSmallString?.[1]) {
    return tooSmallString[1] === '1'
      ? 'Bagian ini wajib diisi'
      : `Minimal ${tooSmallString[1]} karakter`;
  }

  const tooBigString = /too big:\s*expected string to have <=(\d+)/i.exec(trimmed);
  if (tooBigString?.[1]) {
    return `Maksimal ${tooBigString[1]} karakter`;
  }

  const tooSmallNumber = /too small:\s*expected (?:number|int) to be >=(\d+)/i.exec(trimmed);
  if (tooSmallNumber?.[1]) {
    return `Nilai minimal adalah ${tooSmallNumber[1]}`;
  }

  const tooBigNumber = /too big:\s*expected (?:number|int) to be <=(\d+)/i.exec(trimmed);
  if (tooBigNumber?.[1]) {
    return `Nilai maksimal adalah ${tooBigNumber[1]}`;
  }

  const tooSmallArray = /too small:\s*expected array to have >=(\d+)/i.exec(trimmed);
  if (tooSmallArray?.[1]) {
    return `Pilih minimal ${tooSmallArray[1]} data`;
  }

  const tooBigArray = /too big:\s*expected array to have <=(\d+)/i.exec(trimmed);
  if (tooBigArray?.[1]) {
    return `Maksimal ${tooBigArray[1]} data yang dapat dipilih`;
  }

  if (/expected int\b|diharapkan int\b/i.test(trimmed)) {
    return 'Mohon masukkan angka bulat tanpa koma atau desimal';
  }

  if (/expected number\b|received nan\b|diharapkan number\b/i.test(trimmed)) {
    return 'Mohon masukkan angka yang benar';
  }

  if (/received (?:null|undefined)\b|diterima (?:null|undefined)\b/i.test(trimmed)) {
    return 'Bagian ini wajib diisi';
  }

  if (
    /^(?:invalid input|too small|too big|invalid string|expected |input tidak valid:\s*diharapkan|terlalu kecil:\s*diharapkan|terlalu besar:\s*diharapkan)/i.test(
      trimmed,
    )
  ) {
    return FRIENDLY_FALLBACK_MESSAGE;
  }

  return trimmed;
}

configureZodLocale();
