import { QR_CODE_REGEX } from '../constants/qr.js';

export function isValidQrCode(code: string): boolean {
  return QR_CODE_REGEX.test(code);
}
