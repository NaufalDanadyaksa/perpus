import { qrCodeSchema } from '@perpus/shared';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import { lookupQrController } from './qr.controller.js';

const qrParamSchema = z
  .object({
    code: qrCodeSchema,
  })
  .strict();

export const qrRouter = Router();

qrRouter.get(
  '/:code',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: qrParamSchema }),
  lookupQrController,
);
