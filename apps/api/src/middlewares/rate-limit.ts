import { ERROR_CODES, type ApiErrorBody } from '@perpus/shared';
import type { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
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

function chatRateLimitHandler(_req: Request, res: Response): void {
  const body: ApiErrorBody = {
    success: false,
    error: {
      code: 'CHAT_RATE_LIMITED',
      message: ERROR_CODES.CHAT_RATE_LIMITED.message,
      details: [],
    },
  };
  res.status(ERROR_CODES.CHAT_RATE_LIMITED.status).json(body);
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

export const chatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: () => env.CHAT_RATE_LIMIT_PER_10_MIN,
  keyGenerator: (req: Request): string =>
    req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? '0.0.0.0'),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: isTestEnv,
  handler: chatRateLimitHandler,
});

export const aiHealthCheckLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  keyGenerator: (req: Request): string =>
    req.user ? `admin-health:${req.user.id}` : ipKeyGenerator(req.ip ?? '0.0.0.0'),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: isTestEnv,
  handler: rateLimitHandler,
});
