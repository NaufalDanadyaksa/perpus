import type { BookCatalogQuery, CreateBookInput, IdParam, UpdateBookInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as booksService from './books.service.js';

export const getCatalogController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, BookCatalogQuery>(res);
  const { items, meta } = await booksService.getCatalog(query);
  sendSuccess(res, items, { meta });
};

export const getBookDetailController: RequestHandler = async (req, res) => {
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  const book = await booksService.getBookDetail(params.id, req.user);
  sendSuccess(res, book);
};

export const createBookController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<CreateBookInput>(res);
  const created = await booksService.createBook(req.user, body, getClientIp(req));
  sendSuccess(res, created, { status: 201, message: 'Buku berhasil ditambahkan' });
};

export const updateBookController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateBookInput, undefined, IdParam>(res);
  const updated = await booksService.updateBook(req.user, params.id, body, getClientIp(req));
  sendSuccess(res, updated, { message: 'Data buku berhasil diperbarui' });
};

export const updateBookCoverController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  const result = await booksService.updateBookCover(
    req.user,
    params.id,
    req.file,
    getClientIp(req),
  );
  sendSuccess(res, result, { message: 'Cover buku berhasil diperbarui' });
};

export const deleteBookCoverController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await booksService.deleteBookCover(req.user, params.id, getClientIp(req));
  sendSuccess(res, { coverUrl: null }, { message: 'Cover buku berhasil dihapus' });
};

export const deleteBookController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await booksService.deleteBook(req.user, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Buku berhasil dihapus' });
};
