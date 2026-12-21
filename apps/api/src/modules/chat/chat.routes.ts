import { chatRequestSchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate, authenticateIfPresent } from '../../middlewares/authenticate.js';
import { aiHealthCheckLimiter, chatLimiter } from '../../middlewares/rate-limit.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  getAiAdminStatusController,
  getChatStatusController,
  postAiHealthCheckController,
  postChatController,
} from './chat.controller.js';

export const chatRouter = Router();

chatRouter.get('/status', getChatStatusController);

chatRouter.post(
  '/',
  authenticateIfPresent,
  chatLimiter,
  validate({ body: chatRequestSchema }),
  postChatController,
);

chatRouter.get('/admin-status', authenticate, requireRole('ADMIN'), getAiAdminStatusController);

chatRouter.post(
  '/health-check',
  authenticate,
  requireRole('ADMIN'),
  aiHealthCheckLimiter,
  postAiHealthCheckController,
);
