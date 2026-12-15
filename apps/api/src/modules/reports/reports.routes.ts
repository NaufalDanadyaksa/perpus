import { dashboardQuerySchema, fineReportQuerySchema, loanReportQuerySchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import {
  dashboardController,
  fineReportController,
  loanReportController,
} from './reports.controller.js';

export const reportsRouter = Router();

reportsRouter.use(authenticate, requireRole('STAFF', 'ADMIN'));

reportsRouter.get('/dashboard', validate({ query: dashboardQuerySchema }), dashboardController);
reportsRouter.get('/loans', validate({ query: loanReportQuerySchema }), loanReportController);
reportsRouter.get('/fines', validate({ query: fineReportQuerySchema }), fineReportController);
