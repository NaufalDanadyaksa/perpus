import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as authService from './auth.service.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './token.service.js';

export const registerController: RequestHandler = async (req, res) => {
  const { body } = getValidated<RegisterInput>(res);
  const session = await authService.register(body, getClientIp(req));

  setRefreshCookie(res, session.rawRefreshToken);
  sendSuccess(
    res,
    {
      user: session.user,
      accessToken: session.accessToken,
    },
    { status: 201, message: 'Registrasi berhasil' },
  );
};

export const loginController: RequestHandler = async (_req, res) => {
  const { body } = getValidated<LoginInput>(res);
  const session = await authService.login(body);

  setRefreshCookie(res, session.rawRefreshToken);
  sendSuccess(
    res,
    {
      user: session.user,
      accessToken: session.accessToken,
    },
    { message: 'Berhasil masuk' },
  );
};

export const refreshController: RequestHandler = async (req, res) => {
  const rawToken = readRefreshCookie(req);
  try {
    const session = await authService.refreshSession(rawToken);
    setRefreshCookie(res, session.rawRefreshToken);
    sendSuccess(
      res,
      {
        user: session.user,
        accessToken: session.accessToken,
      },
      { message: 'Sesi berhasil diperbarui' },
    );
  } catch (err) {
    if (err instanceof AppError && err.code === 'UNAUTHENTICATED') {
      clearRefreshCookie(res);
    }
    throw err;
  }
};

export const logoutController: RequestHandler = async (req, res) => {
  const rawToken = readRefreshCookie(req);
  await authService.logout(rawToken);
  clearRefreshCookie(res);
  sendSuccess(res, { loggedOut: true }, { message: 'Berhasil keluar' });
};

export const getMeController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const payload = await authService.getMe(req.user.id);
  sendSuccess(res, payload);
};

export const updateMeController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<UpdateProfileInput>(res);
  const user = await authService.updateMe(req.user.id, body);
  sendSuccess(res, { user }, { message: 'Profil berhasil diperbarui' });
};

export const changePasswordController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<ChangePasswordInput>(res);
  const session = await authService.changePassword(req.user.id, body);

  setRefreshCookie(res, session.rawRefreshToken);
  sendSuccess(
    res,
    { accessToken: session.accessToken },
    { message: 'Password berhasil diperbarui' },
  );
};

export const updateMyAvatarController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const user = await authService.updateAvatar(req.user.id, req.file, getClientIp(req));
  sendSuccess(res, { user }, { message: 'Foto profil berhasil diperbarui' });
};

export const deleteMyAvatarController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const user = await authService.deleteAvatar(req.user.id, getClientIp(req));
  sendSuccess(res, { user }, { message: 'Foto profil berhasil dihapus' });
};
