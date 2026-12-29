import type { DashboardQuery, FineReportQuery, LoanReportQuery } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/app-error.js';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as reportsService from './reports.service.js';

export const dashboardController: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new AppError('UNAUTHENTICATED');
  }
  const { query } = getValidated<undefined, DashboardQuery>(res);
  const dashboard = await reportsService.getDashboard(req.user, query);
  sendSuccess(res, dashboard);
};

export const loanReportController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, LoanReportQuery>(res);

  if (query.export === 'csv') {
    const { csv, filename, truncated } = await reportsService.exportLoanReportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (truncated) {
      res.setHeader('X-Truncated', 'true');
    }
    res.status(200).send(csv);
    return;
  }

  const { items, meta } = await reportsService.getLoanReport(query);
  sendSuccess(res, items, { meta });
};

export const fineReportController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, FineReportQuery>(res);

  if (query.export === 'csv') {
    const { csv, filename, truncated } = await reportsService.exportFineReportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (truncated) {
      res.setHeader('X-Truncated', 'true');
    }
    res.status(200).send(csv);
    return;
  }

  const { items, totals, meta } = await reportsService.getFineReport(query);
  sendSuccess(res, { items, totals }, { meta });
};
