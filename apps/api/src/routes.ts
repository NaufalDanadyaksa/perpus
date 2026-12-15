import { Router } from 'express';
import { auditLogsRouter } from './modules/audit-logs/audit-logs.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { booksRouter } from './modules/books/books.routes.js';
import { categoriesRouter } from './modules/categories/categories.routes.js';
import { copiesRouter } from './modules/copies/copies.routes.js';
import { holidaysRouter } from './modules/holidays/holidays.routes.js';
import { operatingHoursRouter } from './modules/operating-hours/operating-hours.routes.js';
import { racksRouter } from './modules/racks/racks.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { usersRouter } from './modules/users/users.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/operating-hours', operatingHoursRouter);
apiRouter.use('/holidays', holidaysRouter);
apiRouter.use('/audit-logs', auditLogsRouter);
apiRouter.use('/categories', categoriesRouter);
apiRouter.use('/racks', racksRouter);
apiRouter.use('/books', booksRouter);
apiRouter.use('/copies', copiesRouter);
