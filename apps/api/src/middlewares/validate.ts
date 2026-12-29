import { configureZodLocale, humanizeValidationMessage } from '@perpus/shared';
import type { RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { AppError } from '../lib/app-error.js';

configureZodLocale();

export interface ValidateSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

export interface ValidationIssueDetail {
  path: string;
  message: string;
}

export interface TypedValidated<TBody = undefined, TQuery = undefined, TParams = undefined> {
  body: TBody;
  query: TQuery;
  params: TParams;
}

export function validate(schemas: ValidateSchemas): RequestHandler {
  return (req, res, next) => {
    const details: ValidationIssueDetail[] = [];
    const validated: { body?: unknown; query?: unknown; params?: unknown } = {};

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            path: issue.path.join('.'),
            message: humanizeValidationMessage(issue.message),
          });
        }
      } else {
        validated.params = parsed.data;
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            path: issue.path.join('.'),
            message: humanizeValidationMessage(issue.message),
          });
        }
      } else {
        validated.query = parsed.data;
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            path: issue.path.join('.'),
            message: humanizeValidationMessage(issue.message),
          });
        }
      } else {
        validated.body = parsed.data;
      }
    }

    if (details.length > 0) {
      next(new AppError('VALIDATION_ERROR', 'Mohon periksa kembali data yang Anda isi', details));
      return;
    }

    res.locals.validated = {
      ...res.locals.validated,
      ...validated,
    };
    next();
  };
}

export function getValidated<TBody = undefined, TQuery = undefined, TParams = undefined>(
  res: Response,
): TypedValidated<TBody, TQuery, TParams> {
  const bag = res.locals.validated;
  if (!bag) {
    throw new AppError('INTERNAL_ERROR', 'Data tervalidasi tidak tersedia pada permintaan ini');
  }

  return bag as TypedValidated<TBody, TQuery, TParams>;
}
