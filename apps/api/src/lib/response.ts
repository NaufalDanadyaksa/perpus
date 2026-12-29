import type { ApiSuccess, PaginatedMeta } from '@perpus/shared';
import type { Response } from 'express';

export interface SendSuccessOptions<M = PaginatedMeta> {
  message?: string;
  meta?: M;
  status?: number;
}

export function sendSuccess<T, M = PaginatedMeta>(
  res: Response,
  data: T,
  opts: SendSuccessOptions<M> = {},
): ApiSuccess<T, M> {
  const { status = 200, message, meta } = opts;

  const payload: ApiSuccess<T, M> = {
    success: true,
    ...(message !== undefined ? { message } : {}),
    data,
    ...(meta !== undefined ? { meta } : {}),
  };

  res.status(status).json(payload);
  return payload;
}
