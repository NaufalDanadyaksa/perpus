import type { UpdateOperatingHoursInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as operatingHoursService from './operating-hours.service.js';

export const getOperatingHoursController: RequestHandler = async (_req, res) => {
  const summary = await operatingHoursService.getOperatingHoursSummary();
  sendSuccess(res, summary);
};

export const updateOperatingHoursController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<UpdateOperatingHoursInput>(res);
  const hours = await operatingHoursService.updateOperatingHours(
    req.user.id,
    body,
    getClientIp(req),
  );
  sendSuccess(res, { hours }, { message: 'Jam operasional berhasil diperbarui' });
};
