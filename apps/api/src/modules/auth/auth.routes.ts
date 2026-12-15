import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { loginLimiter, registerLimiter } from '../../middlewares/rate-limit.js';
import { validate } from '../../middlewares/validate.js';
import {
  changePasswordController,
  getMeController,
  loginController,
  logoutController,
  refreshController,
  registerController,
  updateMeController,
} from './auth.controller.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  registerLimiter,
  validate({ body: registerSchema }),
  registerController,
);
authRouter.post('/login', loginLimiter, validate({ body: loginSchema }), loginController);
authRouter.post('/refresh', refreshController);
authRouter.post('/logout', logoutController);

authRouter.get('/me', authenticate, getMeController);
authRouter.patch('/me', authenticate, validate({ body: updateProfileSchema }), updateMeController);
authRouter.patch(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  changePasswordController,
);
