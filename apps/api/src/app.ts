import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { now } from './lib/clock.js';
import { logger } from './lib/logger.js';
import { sendSuccess } from './lib/response.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { apiRouter } from './routes.js';

export function resolveUploadDir(): string {
  return path.isAbsolute(env.UPLOAD_DIR)
    ? env.UPLOAD_DIR
    : path.resolve(process.cwd(), env.UPLOAD_DIR);
}

export function resolveUploadsStaticRoot(): string {
  return path.dirname(resolveUploadDir());
}

export function resolveAvatarUploadDir(): string {
  return path.join(resolveUploadsStaticRoot(), 'avatars');
}

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );

  // Pastikan direktori penyimpanan cover dan foto profil tersedia saat boot
  fs.mkdirSync(resolveUploadDir(), { recursive: true });
  fs.mkdirSync(resolveAvatarUploadDir(), { recursive: true });

  app.use(
    '/uploads',
    express.static(resolveUploadsStaticRoot(), {
      index: false,
      dotfiles: 'deny',
      maxAge: '7d',
    }),
  );

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    sendSuccess(
      res,
      {
        status: 'ok',
        database: 'up',
        timestamp: now().toISOString(),
      },
      { message: 'Layanan berjalan normal' },
    );
  });

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
