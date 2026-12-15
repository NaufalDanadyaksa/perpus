import type { UpdateSettingsInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as settingsService from './settings.service.js';

export const getSettingsController: RequestHandler = async (req, res) => {
  const isStaffOrAdmin = req.user?.role === 'STAFF' || req.user?.role === 'ADMIN';
  if (isStaffOrAdmin) {
    const all = await settingsService.getSettings();
    sendSuccess(res, all);
    return;
  }

  const publicSettings = await settingsService.getPublicSettings();
  sendSuccess(res, publicSettings);
};

export const updateSettingsController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<UpdateSettingsInput>(res);
  const updated = await settingsService.updateSettings(req.user.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Pengaturan sistem berhasil diperbarui' });
};
