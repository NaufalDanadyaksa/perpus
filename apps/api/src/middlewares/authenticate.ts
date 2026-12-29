import { ROLES, uuidSchema } from '@perpus/shared';
import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../lib/app-error.js';
import type { AuthRequestUser } from '../types/express.d.ts';

const accessTokenPayloadSchema = z.object({
  sub: uuidSchema,
  role: z.enum(ROLES),
});

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || !parts[0] || !/^Bearer$/i.test(parts[0]) || !parts[1]) {
    return null;
  }

  return parts[1];
}

function verifyAccessToken(token: string): AuthRequestUser {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  });

  const parsed = accessTokenPayloadSchema.safeParse(decoded);
  if (!parsed.success) {
    throw new AppError('UNAUTHENTICATED');
  }

  return {
    id: parsed.data.sub,
    role: parsed.data.role,
  };
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError('UNAUTHENTICATED'));
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('TOKEN_EXPIRED'));
      return;
    }
    next(new AppError('UNAUTHENTICATED'));
  }
};

export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    req.user = verifyAccessToken(token);
  } catch {
    // Token invalid/expired di rute publik diabaikan (dianggap guest)
  }

  next();
};

export const authenticateIfPresent: RequestHandler = (req, _res, next) => {
  const rawHeader = req.headers.authorization;
  if (!rawHeader) {
    next();
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError('TOKEN_INVALID'));
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('TOKEN_EXPIRED'));
      return;
    }
    next(new AppError('TOKEN_INVALID'));
  }
};
