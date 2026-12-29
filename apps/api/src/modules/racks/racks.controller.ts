import type { CreateRackInput, IdParam, ListRacksQuery, UpdateRackInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as racksService from './racks.service.js';

export const listRacksController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, ListRacksQuery>(res);
  const { items, meta } = await racksService.listRacks(query);
  sendSuccess(res, items, meta ? { meta } : {});
};

export const createRackController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<CreateRackInput>(res);
  const created = await racksService.createRack(req.user.id, body, getClientIp(req));
  sendSuccess(res, created, { status: 201, message: 'Rak berhasil ditambahkan' });
};

export const updateRackController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateRackInput, undefined, IdParam>(res);
  const updated = await racksService.updateRack(req.user.id, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Rak berhasil diperbarui' });
};

export const deleteRackController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await racksService.deleteRack(req.user.id, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Rak berhasil dihapus' });
};
