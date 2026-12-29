import { createHolidaySchema, idParamSchema, listHolidaysQuerySchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  createHolidayController,
  deleteHolidayController,
  listHolidaysController,
} from './holidays.controller.js';

export const holidaysRouter = Router();

holidaysRouter.get('/', validate({ query: listHolidaysQuerySchema }), listHolidaysController);
holidaysRouter.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({ body: createHolidaySchema }),
  createHolidayController,
);
holidaysRouter.delete(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate({ params: idParamSchema }),
  deleteHolidayController,
);
