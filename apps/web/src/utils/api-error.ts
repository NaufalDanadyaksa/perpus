import { configureZodLocale, humanizeValidationMessage } from '@perpus/shared';
import axios from 'axios';
import type { ZodError } from 'zod';

configureZodLocale();

export interface ParsedApiError {
  code: string;
  message: string;
  details: unknown[];
  fieldErrors: Record<string, string>;
  status?: number;
}

interface RawErrorPayload {
  success?: unknown;
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

function extractFieldErrors(details: unknown[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const item of details) {
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      const key =
        typeof rec['path'] === 'string'
          ? rec['path']
          : typeof rec['field'] === 'string'
            ? rec['field']
            : '';
      const rawMsg = typeof rec['message'] === 'string' ? rec['message'] : '';
      if (key && rawMsg && !map[key]) {
        map[key] = humanizeValidationMessage(rawMsg);
      }
    }
  }
  return map;
}

function extractFirstDetailMessage(details: unknown[]): string | null {
  for (const item of details) {
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      const rawMsg = typeof rec['message'] === 'string' ? rec['message'].trim() : '';
      if (rawMsg.length > 0) {
        return humanizeValidationMessage(rawMsg);
      }
    }
  }
  return null;
}

export function extractApiError(err: unknown): ParsedApiError {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const data = err.response?.data as RawErrorPayload | undefined;

    if (status === 429) {
      const serverMsg =
        typeof data?.error?.message === 'string' && data.error.message.trim().length > 0
          ? data.error.message
          : 'Terlalu banyak percobaan. Coba lagi dalam beberapa menit.';
      return {
        code: 'RATE_LIMITED',
        message: serverMsg,
        details: [],
        fieldErrors: {},
        status: 429,
      };
    }

    if (data && typeof data === 'object' && data.error && typeof data.error === 'object') {
      const code = typeof data.error.code === 'string' ? data.error.code : 'API_ERROR';
      const details = Array.isArray(data.error.details) ? data.error.details : [];
      const fieldErrors = extractFieldErrors(details);

      const rawMessage =
        typeof data.error.message === 'string' && data.error.message.trim().length > 0
          ? data.error.message
          : 'Permintaan tidak dapat diproses.';

      let message =
        code === 'VALIDATION_ERROR' ? humanizeValidationMessage(rawMessage) : rawMessage;

      if (code === 'VALIDATION_ERROR' && Object.keys(fieldErrors).length === 0) {
        const specificDetail = extractFirstDetailMessage(details);
        if (specificDetail) {
          message = specificDetail;
        }
      }

      const result: ParsedApiError = {
        code,
        message,
        details,
        fieldErrors,
      };
      if (status !== undefined) {
        result.status = status;
      }
      return result;
    }

    const fallback: ParsedApiError = {
      code: 'NETWORK_ERROR',
      message:
        status !== undefined
          ? `Terjadi kesalahan pada server (kode ${String(status)}).`
          : 'Terjadi kesalahan jaringan. Periksa koneksi Anda lalu coba lagi.',
      details: [],
      fieldErrors: {},
    };
    if (status !== undefined) {
      fallback.status = status;
    }
    return fallback;
  }

  if (err instanceof Error) {
    return {
      code: 'CLIENT_ERROR',
      message: humanizeValidationMessage(err.message || 'Terjadi kesalahan tidak terduga.'),
      details: [],
      fieldErrors: {},
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'Terjadi kesalahan jaringan. Coba lagi.',
    details: [],
    fieldErrors: {},
  };
}

export function zodIssuesToFieldErrors(zodError: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of zodError.issues) {
    const key = issue.path.map(String).join('.');
    if (key && !result[key]) {
      result[key] = humanizeValidationMessage(issue.message);
    }
  }
  return result;
}
