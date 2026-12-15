import {
  borrowSchema,
  copyQrParamSchema,
  listLoansQuerySchema,
  loanIdParamSchema,
  returnSchema,
} from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  borrowLoansController,
  getLoanDetailController,
  listLoansController,
  renewLoanController,
  returnLoanController,
  returnPreviewController,
} from './loans.controller.js';

export const loansRouter = Router();

loansRouter.use(authenticate);

loansRouter.post(
  '/borrow',
  requireRole('STAFF', 'ADMIN'),
  validate({ body: borrowSchema }),
  borrowLoansController,
);

loansRouter.get(
  '/return-preview/:copyQrCode',
  requireRole('STAFF', 'ADMIN'),
  validate({ params: copyQrParamSchema }),
  returnPreviewController,
);

loansRouter.post(
  '/:loanId/return',
  requireRole('STAFF', 'ADMIN'),
  validate({ params: loanIdParamSchema, body: returnSchema }),
  returnLoanController,
);

loansRouter.post(
  '/:loanId/renew',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ params: loanIdParamSchema }),
  renewLoanController,
);

loansRouter.get(
  '/',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ query: listLoansQuerySchema }),
  listLoansController,
);

loansRouter.get(
  '/:loanId',
  requireRole('MEMBER', 'STAFF', 'ADMIN'),
  validate({ params: loanIdParamSchema }),
  getLoanDetailController,
);
