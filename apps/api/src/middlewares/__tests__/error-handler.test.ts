import express from 'express';
import multer from 'multer';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { errorHandler } from '../error-handler.js';
import { notFoundHandler } from '../not-found.js';

function createErrorTestApp(): express.Express {
  const app = express();
  app.use(express.json());

  app.get('/app-error', () => {
    throw new AppError('QR_NOT_FOUND');
  });

  app.get('/zod-error', () => {
    z.object({ email: z.email() }).parse({ email: 'not-an-email' });
  });

  app.get('/prisma-p2002', () => {
    throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '7.10.1',
      meta: { target: ['email'] },
    });
  });

  app.get('/prisma-p2025', () => {
    throw new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025',
      clientVersion: '7.10.1',
    });
  });

  app.get('/prisma-p2003', () => {
    throw new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
      code: 'P2003',
      clientVersion: '7.10.1',
    });
  });

  app.get('/multer-too-large', () => {
    throw new multer.MulterError('LIMIT_FILE_SIZE');
  });

  app.get('/multer-other', () => {
    throw new multer.MulterError('LIMIT_UNEXPECTED_FILE');
  });

  app.post('/json-echo', (req, res) => {
    res.json({ received: req.body as unknown });
  });

  app.get('/unexpected', () => {
    throw new Error('Sensitive database credential detail');
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('errorHandler & notFoundHandler middleware', () => {
  const app = createErrorTestApp();

  it('maps AppError to its defined HTTP status and code', async () => {
    const res = await request(app).get('/app-error');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'QR_NOT_FOUND',
        message: 'Kode QR tidak terdaftar',
        details: [],
      },
    });
  });

  it('maps ZodError to 400 VALIDATION_ERROR with non-technical Indonesian details', async () => {
    const res = await request(app).get('/zod-error');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Mohon periksa kembali data yang Anda isi',
      },
    });
    const body = res.body as { error: { details: Array<{ path: string; message: string }> } };
    expect(body.error.details[0]?.message).not.toMatch(/invalid email|invalid input/i);
  });

  it('maps Prisma P2002 to 409 DUPLICATE_RESOURCE with target fields', async () => {
    const res = await request(app).get('/prisma-p2002');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: 'Data sudah terdaftar',
        details: [{ field: 'email', message: 'Nilai sudah digunakan' }],
      },
    });
  });

  it('maps Prisma P2025 to 404 NOT_FOUND', async () => {
    const res = await request(app).get('/prisma-p2025');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Data tidak ditemukan',
        details: [],
      },
    });
  });

  it('maps Prisma P2003 to 409', async () => {
    const res = await request(app).get('/prisma-p2003');
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'BAD_REQUEST',
      },
    });
  });

  it('maps Multer LIMIT_FILE_SIZE to 413 FILE_TOO_LARGE and other Multer errors to 400', async () => {
    const largeRes = await request(app).get('/multer-too-large');
    expect(largeRes.status).toBe(413);
    expect(largeRes.body).toMatchObject({
      success: false,
      error: { code: 'FILE_TOO_LARGE' },
    });

    const otherRes = await request(app).get('/multer-other');
    expect(otherRes.status).toBe(400);
    expect(otherRes.body).toMatchObject({
      success: false,
      error: { code: 'BAD_REQUEST' },
    });
  });

  it('maps malformed JSON body SyntaxError to 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/json-echo')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'BAD_REQUEST',
      },
    });
  });

  it('maps oversized JSON payloads to 413 instead of 500', async () => {
    const smallLimitApp = express();
    smallLimitApp.use(express.json({ limit: '100b' }));
    smallLimitApp.post('/tiny', (_req, res) => {
      res.json({ ok: true });
    });
    smallLimitApp.use(errorHandler);

    const res = await request(smallLimitApp)
      .post('/tiny')
      .send({ data: 'x'.repeat(500) });

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'BAD_REQUEST' },
    });
  });

  it('maps unknown errors to 500 INTERNAL_ERROR without leaking error messages or stack', async () => {
    const res = await request(app).get('/unexpected');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan internal pada server',
        details: [],
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('Sensitive');
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });

  it('maps unmatched routes via notFoundHandler to 404 NOT_FOUND', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Endpoint tidak ditemukan',
        details: [],
      },
    });
  });
});
