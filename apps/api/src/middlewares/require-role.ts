import type { Role } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../lib/app-error.js';

export function requireRole(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError('UNAUTHENTICATED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('FORBIDDEN'));
      return;
    }

    next();
  };
}
