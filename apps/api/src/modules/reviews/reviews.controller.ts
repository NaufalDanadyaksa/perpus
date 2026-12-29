import type {
  IdParam,
  ListAdminReviewsQuery,
  ListReviewsQuery,
  ModerateReviewInput,
  UpsertReviewInput,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as reviewsService from './reviews.service.js';

interface BookIdParam {
  bookId: string;
}

export const listBookReviewsController: RequestHandler = async (req, res) => {
  const { params, query } = getValidated<undefined, ListReviewsQuery, BookIdParam>(res);
  const { items, meta } = await reviewsService.listBookReviews(params.bookId, query, req.user);
  sendSuccess(res, items, { meta });
};

export const upsertBookReviewController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpsertReviewInput, undefined, BookIdParam>(res);
  const { review, created } = await reviewsService.upsertBookReview(req.user, params.bookId, body);
  sendSuccess(res, review, {
    status: created ? 201 : 200,
    message: created ? 'Ulasan berhasil ditambahkan' : 'Ulasan berhasil diperbarui',
  });
};

export const listAdminReviewsController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, ListAdminReviewsQuery>(res);
  const { items, meta } = await reviewsService.listAdminReviews(query);
  sendSuccess(res, items, { meta });
};

export const moderateReviewController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<ModerateReviewInput, undefined, IdParam>(res);
  const updated = await reviewsService.moderateReview(req.user, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Moderasi ulasan berhasil diperbarui' });
};

export const deleteReviewController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await reviewsService.deleteReview(req.user, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Ulasan berhasil dihapus' });
};
