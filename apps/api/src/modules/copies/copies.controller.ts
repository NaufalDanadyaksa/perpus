import type {
  AddCopiesInput,
  CopyIdParam,
  IdParam,
  ListCopiesQuery,
  PrintLabelsInput,
  UpdateCopyInput,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as copiesService from './copies.service.js';

export const listBookCopiesController: RequestHandler = async (_req, res) => {
  const { params, query } = getValidated<undefined, ListCopiesQuery, IdParam>(res);
  const { items, meta } = await copiesService.listCopiesByBook(params.id, query);
  sendSuccess(res, items, { meta });
};

export const addBookCopiesController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<AddCopiesInput, undefined, IdParam>(res);
  const created = await copiesService.addCopies(req.user.id, params.id, body, getClientIp(req));
  sendSuccess(res, created, {
    status: 201,
    message: `${String(created.length)} eksemplar berhasil ditambahkan`,
  });
};

export const updateCopyController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateCopyInput, undefined, CopyIdParam>(res);
  const updated = await copiesService.updateCopy(req.user.id, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Eksemplar buku berhasil diperbarui' });
};

export const deleteCopyController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, CopyIdParam>(res);
  await copiesService.deleteCopy(req.user.id, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Eksemplar buku berhasil dihapus' });
};

export const printLabelsController: RequestHandler = async (_req, res) => {
  const { body } = getValidated<PrintLabelsInput>(res);
  const result = await copiesService.printLabels(body.copyIds);
  sendSuccess(res, result);
};
