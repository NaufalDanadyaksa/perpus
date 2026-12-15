import { ERROR_CODES, type ApiErrorBody } from '@perpus/shared';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

function rateLimitHandler(_req: Request, res: Response): void {
  const body: ApiErrorBody = {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: ERROR_CODES.RATE_LIMITED.message,
      details: [],
    },
  };
  res.status(ERROR_CODES.RATE_LIMITED.status).json(body);
}

const isTestEnv = (): boolean => env.NODE_ENV === 'test';

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: isTestEnv,
  handler: rateLimitHandler,
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: isTestEnv,
  handler: rateLimitHandler,
});
