import { describe, expect, it } from 'vitest';
import { QR_ALPHABET, QR_LENGTH } from '../constants/qr.js';
import { ERROR_CODES } from '../errors/error-codes.js';
import { qrCodeSchema } from '../schemas/common.js';
import { isValidQrCode } from '../utils/qr.js';

describe('QR code and error code invariants', () => {
  it('defines a 62-character unique alphanumeric QR alphabet', () => {
    expect(QR_LENGTH).toBe(5);
    expect(QR_ALPHABET).toHaveLength(62);
    expect(new Set(QR_ALPHABET.split('')).size).toBe(62);
  });

  it('validates 5-char alphanumeric QR codes strictly without case normalization', () => {
    expect(isValidQrCode('aB12c')).toBe(true);
    expect(isValidQrCode('aB12')).toBe(false);
    expect(isValidQrCode('aB12c3')).toBe(false);
    expect(isValidQrCode('aB-2c')).toBe(false);
    expect(isValidQrCode('aB12 ')).toBe(false);
    expect(qrCodeSchema.parse('aB12c')).toBe('aB12c');
  });

  it('defines unique error codes with valid HTTP statuses', () => {
    const keys = Object.keys(ERROR_CODES);
    expect(keys.length).toBeGreaterThanOrEqual(30);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of Object.values(ERROR_CODES)) {
      expect(entry.status).toBeGreaterThanOrEqual(400);
      expect(entry.status).toBeLessThan(600);
      expect(entry.message.length).toBeGreaterThan(0);
    }
  });
});
