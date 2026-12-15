import {
  addCopiesSchema,
  bookCatalogQuerySchema,
  createBookSchema,
  idParamSchema,
  listCopiesQuerySchema,
  updateBookSchema,
} from '@perpus/shared';
import { Router } from 'express';
import { coverUpload } from '../../config/multer.js';
import { authenticate, optionalAuth } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import { addBookCopiesController, listBookCopiesController } from '../copies/copies.controller.js';
import {
  createBookController,
  deleteBookController,
  deleteBookCoverController,
  getBookDetailController,
  getCatalogController,
  updateBookController,
  updateBookCoverController,
} from './books.controller.js';

export const booksRouter = Router();

booksRouter.get('/', validate({ query: bookCatalogQuerySchema }), getCatalogController);
booksRouter.get('/:id', optionalAuth, validate({ params: idParamSchema }), getBookDetailController);

booksRouter.post(
  '/',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ body: createBookSchema }),
  createBookController,
);
booksRouter.patch(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, body: updateBookSchema }),
  updateBookController,
);
booksRouter.put(
  '/:id/cover',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  coverUpload.single('cover'),
  updateBookCoverController,
);
booksRouter.delete(
  '/:id/cover',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  deleteBookCoverController,
);
booksRouter.delete(
  '/:id',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema }),
  deleteBookController,
);

// Eksemplar per buku
booksRouter.get(
  '/:id/copies',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, query: listCopiesQuerySchema }),
  listBookCopiesController,
);
booksRouter.post(
  '/:id/copies',
  authenticate,
  requireRole('STAFF', 'ADMIN'),
  validate({ params: idParamSchema, body: addCopiesSchema }),
  addBookCopiesController,
);
