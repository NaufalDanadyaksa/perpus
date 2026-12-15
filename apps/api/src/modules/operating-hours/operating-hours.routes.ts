import { updateOperatingHoursSchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  getOperatingHoursController,
  updateOperatingHoursController,
} from './operating-hours.controller.js';

export const operatingHoursRouter = Router();

operatingHoursRouter.get('/', getOperatingHoursController);
operatingHoursRouter.put(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({ body: updateOperatingHoursSchema }),
  updateOperatingHoursController,
);
