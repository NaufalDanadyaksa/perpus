import { idParamSchema, listFinesQuerySchema, waiveFineSchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  getFineReceiptController,
  listFinesController,
  payFineController,
  waiveFineController,
} from './fines.controller.js';

export const finesRouter = Router();

finesRouter.use(authenticate);

finesRouter.get(
  '/',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ query: listFinesQuerySchema }),
  listFinesController,
);

finesRouter.post(
  '/:id/pay',
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  payFineController,
);

finesRouter.post(
  '/:id/waive',
  requireRole('ADMIN'),
  validate({ params: idParamSchema, body: waiveFineSchema }),
  waiveFineController,
);

finesRouter.get(
  '/:id/receipt',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  getFineReceiptController,
);
