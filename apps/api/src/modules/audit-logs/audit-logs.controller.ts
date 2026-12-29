import type { AuditLogQuery } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as auditService from './audit.service.js';

export const listAuditLogsController: RequestHandler = async (_req, res) => {
  const { query } = getValidated<undefined, AuditLogQuery>(res);
  const { items, meta } = await auditService.listAuditLogs(query);
  sendSuccess(res, items, { meta });
};
