import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  createUserController,
  deleteUserController,
  getUserDetailController,
  listUsersController,
  updateUserController,
  updateUserStatusController,
} from './users.controller.js';

export const usersRouter = Router();

usersRouter.use(authenticate, requireRole('STAFF', 'ADMIN'));

usersRouter.get('/', validate({ query: listUsersQuerySchema }), listUsersController);
usersRouter.post('/', validate({ body: createUserSchema }), createUserController);
usersRouter.get('/:id', validate({ params: userIdParamSchema }), getUserDetailController);
usersRouter.patch(
  '/:id',
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  updateUserController,
);
usersRouter.patch(
  '/:id/status',
  validate({ params: userIdParamSchema, body: updateUserStatusSchema }),
  updateUserStatusController,
);
usersRouter.delete(
  '/:id',
  requireRole('ADMIN'),
  validate({ params: userIdParamSchema }),
  deleteUserController,
);
