import {
  createRackSchema,
  idParamSchema,
  listRacksQuerySchema,
  updateRackSchema,
} from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  createRackController,
  deleteRackController,
  listRacksController,
  updateRackController,
} from './racks.controller.js';

export const racksRouter = Router();

racksRouter.get('/', validate({ query: listRacksQuerySchema }), listRacksController);

racksRouter.post(
  '/',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ body: createRackSchema }),
  createRackController,
);
racksRouter.patch(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, body: updateRackSchema }),
  updateRackController,
);
racksRouter.delete(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  deleteRackController,
);
