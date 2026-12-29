import type {
  CreateCategoryInput,
  IdParam,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as categoriesService from './categories.service.js';

export const listCategoriesController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, ListCategoriesQuery>(res);
  const { items, meta } = await categoriesService.listCategories(query);
  sendSuccess(res, items, meta ? { meta } : {});
};

export const createCategoryController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<CreateCategoryInput>(res);
  const created = await categoriesService.createCategory(req.user.id, body, getClientIp(req));
  sendSuccess(res, created, { status: 201, message: 'Kategori berhasil ditambahkan' });
};

export const updateCategoryController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<UpdateCategoryInput, undefined, IdParam>(res);
  const updated = await categoriesService.updateCategory(
    req.user.id,
    params.id,
    body,
    getClientIp(req),
  );
  sendSuccess(res, updated, { message: 'Kategori berhasil diperbarui' });
};

export const deleteCategoryController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, IdParam>(res);
  await categoriesService.deleteCategory(req.user.id, params.id, getClientIp(req));
  sendSuccess(res, { deleted: true }, { message: 'Kategori berhasil dihapus' });
};
