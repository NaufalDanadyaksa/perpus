import axios from 'axios';
import type { ZodError } from 'zod';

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
      const msg = typeof rec['message'] === 'string' ? rec['message'] : '';
      if (key && msg && !map[key]) {
        map[key] = msg;
      }
    }
  }
  return map;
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
      const message =
        typeof data.error.message === 'string'
          ? data.error.message
          : 'Permintaan tidak dapat diproses.';
      const details = Array.isArray(data.error.details) ? data.error.details : [];
      const result: ParsedApiError = {
        code,
        message,
        details,
        fieldErrors: extractFieldErrors(details),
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
          ? `Terjadi kesalahan pada server (HTTP ${String(status)}).`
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
      message: err.message || 'Terjadi kesalahan tidak terduga.',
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
      result[key] = issue.message;
    }
  }
  return result;
}
