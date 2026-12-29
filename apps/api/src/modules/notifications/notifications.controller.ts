import type { IdParam, ListNotificationsQuery } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as notificationService from './notification.service.js';

export const listNotificationsController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { query } = getValidated<undefined, ListNotificationsQuery>(res);
  const { items, unreadCount, meta } = await notificationService.listNotifications(
    req.user.id,
    query,
  );
  sendSuccess(res, { items, unreadCount }, { meta });
};

export const unreadCountController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const unreadCount = await notificationService.getUnreadCount(req.user.id);
  sendSuccess(res, { unreadCount });
};

export const markAsReadController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await notificationService.markNotificationAsRead(req.user.id, params.id);
  sendSuccess(res, { isRead: true }, { message: 'Notifikasi ditandai sudah dibaca' });
};

export const markAllAsReadController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const updated = await notificationService.markAllNotificationsAsRead(req.user.id);
  sendSuccess(res, { updated }, { message: 'Semua notifikasi ditandai sudah dibaca' });
};
