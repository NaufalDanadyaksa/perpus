import type { CreateHolidayInput, IdParam, ListHolidaysQuery } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as holidaysService from './holidays.service.js';

export const listHolidaysController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, ListHolidaysQuery>(res);
  const holidays = await holidaysService.listHolidays(query);
  sendSuccess(res, holidays);
};

export const createHolidayController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<CreateHolidayInput>(res);
  const created = await holidaysService.createHoliday(req.user.id, body, getClientIp(req));
  sendSuccess(res, created, { status: 201, message: 'Hari libur berhasil ditambahkan' });
};

export const deleteHolidayController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await holidaysService.deleteHoliday(req.user.id, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Hari libur berhasil dihapus' });
};
