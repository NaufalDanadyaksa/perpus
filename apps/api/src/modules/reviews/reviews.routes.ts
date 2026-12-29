import { idParamSchema, listAdminReviewsQuerySchema, moderateReviewSchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  deleteReviewController,
  listAdminReviewsController,
  moderateReviewController,
} from './reviews.controller.js';

export const reviewsRouter = Router();

reviewsRouter.use(authenticate);

reviewsRouter.get(
  '/',
  requireRole('STAFF', 'ADMIN'),
  validate({ query: listAdminReviewsQuerySchema }),
  listAdminReviewsController,
);

reviewsRouter.patch(
  '/:id/moderation',
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, body: moderateReviewSchema }),
  moderateReviewController,
);

reviewsRouter.delete(
  '/:id',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  deleteReviewController,
);
