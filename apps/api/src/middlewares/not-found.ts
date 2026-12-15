import type { RequestHandler } from 'express';
import { AppError } from '../lib/app-error.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 'Endpoint tidak ditemukan'));
};
