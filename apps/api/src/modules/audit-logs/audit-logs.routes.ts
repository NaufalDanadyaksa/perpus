import { auditLogQuerySchema } from '@perpus/shared';
import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole } from '../../middlewares/require-role.js';
import { validate } from '../../middlewares/validate.js';
import { listAuditLogsController } from './audit-logs.controller.js';

export const auditLogsRouter = Router();

auditLogsRouter.use(authenticate, requireRole('ADMIN'));
auditLogsRouter.get('/', validate({ query: auditLogQuerySchema }), listAuditLogsController);
