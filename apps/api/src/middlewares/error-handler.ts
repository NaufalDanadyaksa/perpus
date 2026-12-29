import {
  ERROR_CODES,
  humanizeValidationMessage,
  type ApiErrorBody,
  type ErrorCode,
} from '@perpus/shared';
import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/app-error.js';
import { logger } from '../lib/logger.js';

function buildErrorBody(code: ErrorCode, message: string, details: unknown[] = []): ApiErrorBody {
  return {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };
}

function isJsonSyntaxError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const candidate = err as SyntaxError & { status?: unknown; type?: unknown };
  return candidate.status === 400 && candidate.type === 'entity.parse.failed';
}

function isPayloadTooLargeError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const candidate = err as { type?: unknown; status?: unknown };
  return candidate.type === 'entity.too.large' || candidate.status === 413;
}

function extractPrismaUniqueFields(meta: Record<string, unknown> | undefined): string[] {
  if (!meta) {
    return [];
  }

  const target = meta['target'];
  if (Array.isArray(target)) {
    return target.filter((item): item is string => typeof item === 'string');
  }
  if (typeof target === 'string') {
    return [target];
  }

  const driverError = meta['driverAdapterError'];
  if (driverError && typeof driverError === 'object') {
    const cause = (driverError as Record<string, unknown>)['cause'];
    if (cause && typeof cause === 'object') {
      const constraint = (cause as Record<string, unknown>)['constraint'];
      if (constraint && typeof constraint === 'object') {
        const fields = (constraint as Record<string, unknown>)['fields'];
        if (Array.isArray(fields)) {
          return fields.filter((item): item is string => typeof item === 'string');
        }
      }
    }
  }

  return [];
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    if (err.status >= 500) {
      logger.error(
        { err, method: req.method, path: req.originalUrl, code: err.code },
        'Server AppError',
      );
    }
    res.status(err.status).json(buildErrorBody(err.code, err.message, err.details));
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: humanizeValidationMessage(issue.message),
    }));
    res
      .status(ERROR_CODES.VALIDATION_ERROR.status)
      .json(
        buildErrorBody('VALIDATION_ERROR', 'Mohon periksa kembali data yang Anda isi', details),
      );
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const fields = extractPrismaUniqueFields(err.meta);
      const details = fields.map((field) => ({
        field,
        message: 'Nilai sudah digunakan',
      }));
      res
        .status(ERROR_CODES.DUPLICATE_RESOURCE.status)
        .json(
          buildErrorBody('DUPLICATE_RESOURCE', ERROR_CODES.DUPLICATE_RESOURCE.message, details),
        );
      return;
    }

    if (err.code === 'P2025') {
      res
        .status(ERROR_CODES.NOT_FOUND.status)
        .json(buildErrorBody('NOT_FOUND', ERROR_CODES.NOT_FOUND.message));
      return;
    }

    if (err.code === 'P2003') {
      res
        .status(409)
        .json(
          buildErrorBody(
            'BAD_REQUEST',
            'Operasi ditolak karena melanggar relasi data yang masih digunakan',
          ),
        );
      return;
    }
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res
        .status(ERROR_CODES.FILE_TOO_LARGE.status)
        .json(buildErrorBody('FILE_TOO_LARGE', ERROR_CODES.FILE_TOO_LARGE.message));
      return;
    }
    res
      .status(ERROR_CODES.BAD_REQUEST.status)
      .json(buildErrorBody('BAD_REQUEST', 'Gagal memproses file yang diunggah'));
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res
      .status(413)
      .json(buildErrorBody('BAD_REQUEST', 'Ukuran data yang dikirim melebihi batas maksimal'));
    return;
  }

  if (isJsonSyntaxError(err)) {
    res
      .status(ERROR_CODES.BAD_REQUEST.status)
      .json(buildErrorBody('BAD_REQUEST', 'Format data permintaan tidak dapat diproses'));
    return;
  }

  logger.error({ err, method: req.method, path: req.originalUrl }, 'Unhandled server error');
  res
    .status(ERROR_CODES.INTERNAL_ERROR.status)
    .json(buildErrorBody('INTERNAL_ERROR', ERROR_CODES.INTERNAL_ERROR.message));
};
