import { randomInt } from 'node:crypto';
import { QR_ALPHABET, QR_LENGTH } from '@perpus/shared';

/**
 * Menghasilkan kandidat kode QR 5 karakter alfanumerik case-sensitive
 * menggunakan CSPRNG (`crypto.randomInt`).
 */
export function randomQrCandidate(): string {
  let code = '';
  for (let i = 0; i < QR_LENGTH; i += 1) {
    const index = randomInt(0, QR_ALPHABET.length);
    const char = QR_ALPHABET.charAt(index);
    code += char;
  }
  return code;
}
