import {
  createCategorySchema,
  idParamSchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  createCategoryController,
  deleteCategoryController,
  listCategoriesController,
  updateCategoryController,
} from './categories.controller.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', validate({ query: listCategoriesQuerySchema }), listCategoriesController);

categoriesRouter.post(
  '/',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ body: createCategorySchema }),
  createCategoryController,
);
categoriesRouter.patch(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, body: updateCategorySchema }),
  updateCategoryController,
);
categoriesRouter.delete(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  deleteCategoryController,
);
