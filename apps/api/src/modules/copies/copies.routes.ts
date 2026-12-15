import { copyIdParamSchema, printLabelsSchema, updateCopySchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  deleteCopyController,
  printLabelsController,
  updateCopyController,
} from './copies.controller.js';

export const copiesRouter = Router();

copiesRouter.use(authenticate, requireRole('STAFF', 'ADMIN'));

copiesRouter.post('/print-labels', validate({ body: printLabelsSchema }), printLabelsController);
copiesRouter.patch(
  '/:id',
  validate({ params: copyIdParamSchema, body: updateCopySchema }),
  updateCopyController,
);
copiesRouter.delete('/:id', validate({ params: copyIdParamSchema }), deleteCopyController);
