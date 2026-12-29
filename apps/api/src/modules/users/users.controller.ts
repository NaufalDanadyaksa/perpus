import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UpdateUserStatusInput,
  UserIdParam,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as usersService from './users.service.js';

export const listUsersController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { query } = getValidated<undefined, ListUsersQuery>(res);
  const { items, meta } = await usersService.list(req.user, query);
  sendSuccess(res, items, { meta });
};

export const createUserController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<CreateUserInput>(res);
  const created = await usersService.create(req.user, body, getClientIp(req));
  sendSuccess(res, created, { status: 201, message: 'Pengguna berhasil ditambahkan' });
};

export const getUserDetailController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, UserIdParam>(res);
  const user = await usersService.getDetail(req.user, params.id);
  sendSuccess(res, user);
};

export const updateUserController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateUserInput, undefined, UserIdParam>(res);
  const updated = await usersService.update(req.user, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Data pengguna berhasil diperbarui' });
};

export const updateUserStatusController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateUserStatusInput, undefined, UserIdParam>(res);
  const updated = await usersService.updateStatus(req.user, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Status pengguna berhasil diperbarui' });
};

export const deleteUserController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, UserIdParam>(res);
  await usersService.remove(req.user, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Pengguna berhasil dihapus' });
};
