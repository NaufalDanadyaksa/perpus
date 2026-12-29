import { idParamSchema, listNotificationsQuerySchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import {
  listNotificationsController,
  markAllAsReadController,
  markAsReadController,
  unreadCountController,
} from './notifications.controller.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  listNotificationsController,
);
notificationsRouter.get('/unread-count', unreadCountController);
notificationsRouter.patch('/read-all', markAllAsReadController);
notificationsRouter.patch('/:id/read', validate({ params: idParamSchema }), markAsReadController);
