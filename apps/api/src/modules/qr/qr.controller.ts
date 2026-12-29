import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as qrService from './qr.service.js';

interface QrCodeParam {
  code: string;
}

export const lookupQrController: RequestHandler = async (_req, res) => {
  const { params } = getValidated<undefined, undefined, QrCodeParam>(res);
  const result = await qrService.lookupQrCode(params.code);
  sendSuccess(res, result);
};
