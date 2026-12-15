import { updateSettingsSchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import { getSettingsController, updateSettingsController } from './settings.controller.js';

export const settingsRouter = Router();

settingsRouter.get('/', optionalAuth, getSettingsController);
settingsRouter.put(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({ body: updateSettingsSchema }),
  updateSettingsController,
);
