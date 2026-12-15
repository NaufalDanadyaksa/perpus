import type {
  BorrowInput,
  CopyQrParam,
  ListLoansQuery,
  LoanIdParam,
  ReturnInput,
} from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { getClientIp } from '../../lib/request-context.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as loansService from './loans.service.js';

export const borrowLoansController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { body } = getValidated<BorrowInput>(res);
  const loans = await loansService.borrowLoans(req.user, body, getClientIp(req));
  sendSuccess(res, loans, {
    status: 201,
    message: `${String(loans.length)} buku berhasil dipinjam`,
  });
};

export const returnPreviewController: RequestHandler = async (_req, res) => {
  const { params } = getValidated<undefined, undefined, CopyQrParam>(res);
  const preview = await loansService.getReturnPreview(params.copyQrCode);
  sendSuccess(res, preview);
};

export const returnLoanController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params, body } = getValidated<ReturnInput, undefined, LoanIdParam>(res);
  const result = await loansService.returnLoan(req.user, params.loanId, body, getClientIp(req));
  sendSuccess(res, result, { message: 'Pengembalian buku berhasil diproses' });
};

export const renewLoanController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, LoanIdParam>(res);
  const renewed = await loansService.renewLoan(req.user, params.loanId, getClientIp(req));
  sendSuccess(res, renewed, { message: 'Perpanjangan peminjaman berhasil' });
};

export const listLoansController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { query } = getValidated<undefined, ListLoansQuery>(res);
  const { items, meta } = await loansService.listLoans(req.user, query);
  sendSuccess(res, items, { meta });
};

export const getLoanDetailController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { params } = getValidated<undefined, undefined, LoanIdParam>(res);
  const loan = await loansService.getLoanDetail(req.user, params.loanId);
  sendSuccess(res, loan);
};
