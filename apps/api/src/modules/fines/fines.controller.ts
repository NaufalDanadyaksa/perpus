import type { IdParam, ListFinesQuery, WaiveFineInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as finesService from './fines.service.js';

export const listFinesController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { query } = getValidated<undefined, ListFinesQuery>(res);
  const { items, summary, meta } = await finesService.listFines(req.user, query);
  sendSuccess(res, { items, summary }, { meta });
};

export const payFineController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  const paid = await finesService.payFine(req.user, params.id, getClientIp(req));
  sendSuccess(res, paid, { message: 'Pembayaran denda berhasil dicatat' });
};

export const waiveFineController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<WaiveFineInput, undefined, IdParam>(res);
  const waived = await finesService.waiveFine(req.user, params.id, body, getClientIp(req));
  sendSuccess(res, waived, { message: 'Denda berhasil dibebaskan' });
};

export const getFineReceiptController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  const receipt = await finesService.getFineReceipt(req.user, params.id);
  sendSuccess(res, receipt);
};
