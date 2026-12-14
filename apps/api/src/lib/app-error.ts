import { ERROR_CODES, type ErrorCode } from '@perpus/shared';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown[];

  constructor(code: ErrorCode, message?: string, details: unknown[] = []) {
    const def = ERROR_CODES[code];
    super(message ?? def.message);
    this.name = 'AppError';
    this.code = code;
    this.status = def.status;
    this.details = details;
  }
}
