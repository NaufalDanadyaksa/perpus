import { qrCodeSchema, uuidSchema } from '@perpus/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../error-handler.js';
import { getValidated, validate } from '../validate.js';

describe('validate middleware', () => {
  it('parses params, query, and body into res.locals.validated without mutating req.query', async () => {
    const app = express();
    app.use(express.json());

    const paramsSchema = z.object({ code: qrCodeSchema }).strict();
    const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1) }).strict();
    const bodySchema = z.object({ id: uuidSchema, title: z.string().trim().min(1) }).strict();

    app.post(
      '/items/:code',
      validate({ params: paramsSchema, query: querySchema, body: bodySchema }),
      (req, res) => {
        const validated = getValidated<
          z.infer<typeof bodySchema>,
          z.infer<typeof querySchema>,
          z.infer<typeof paramsSchema>
        >(res);
        res.status(200).json({
          validated,
          rawQueryPageType: typeof req.query['page'],
        });
      },
    );
    app.use(errorHandler);

    const sampleId = '11111111-1111-4111-8111-111111111111';
    const res = await request(app)
      .post('/items/aB12c?page=3')
      .send({ id: sampleId, title: '  Laskar Pelangi  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      validated: {
        params: { code: 'aB12c' },
        query: { page: 3 },
        body: { id: sampleId, title: 'Laskar Pelangi' },
      },
      rawQueryPageType: 'string',
    });
  });

  it('rejects invalid input and unknown fields with 400 VALIDATION_ERROR and issue details', async () => {
    const app = express();
    app.use(express.json());

    const bodySchema = z
      .object({
        name: z.string().min(2),
      })
      .strict();

    app.post('/items', validate({ body: bodySchema }), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    app.use(errorHandler);

    const res = await request(app).post('/items').send({ name: 'A', extra: true });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Mohon periksa kembali data yang Anda isi',
      },
    });
    const body = res.body as { error: { details: Array<{ path: string; message: string }> } };
    expect(body.error.details.length).toBeGreaterThanOrEqual(2);
    expect(body.error.details.some((item) => item.path === 'name')).toBe(true);
    for (const detail of body.error.details) {
      expect(detail.message).not.toMatch(/invalid input|expected|unrecognized key/i);
    }

    const nullRes = await request(app).post('/items').send({ name: null });
    expect(nullRes.status).toBe(400);
    const nullBody = nullRes.body as {
      error: { details: Array<{ path: string; message: string }> };
    };
    expect(nullBody.error.details[0]?.message).toBe('Bagian ini wajib diisi');
    expect(nullBody.error.details[0]?.message).not.toMatch(/invalid input|expected|null/i);
  });

  it('preserves case sensitivity of 5-char QR codes in params', async () => {
    const app = express();
    const paramsSchema = z.object({ code: qrCodeSchema }).strict();

    app.get('/qr/:code', validate({ params: paramsSchema }), (_req, res) => {
      const { params } = getValidated<undefined, undefined, z.infer<typeof paramsSchema>>(res);
      res.json({ code: params.code });
    });
    app.use(errorHandler);

    const res = await request(app).get('/qr/aB12c');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ code: 'aB12c' });
  });

  it('merges res.locals.validated when multiple validate middlewares are chained', async () => {
    const app = express();
    app.use(express.json());

    const paramsSchema = z.object({ code: qrCodeSchema }).strict();
    const bodySchema = z.object({ note: z.string().min(1) }).strict();

    app.post(
      '/chained/:code',
      validate({ params: paramsSchema }),
      validate({ body: bodySchema }),
      (_req, res) => {
        const validated = getValidated<
          z.infer<typeof bodySchema>,
          undefined,
          z.infer<typeof paramsSchema>
        >(res);
        res.json({ code: validated.params.code, note: validated.body.note });
      },
    );
    app.use(errorHandler);

    const res = await request(app).post('/chained/Xy90z').send({ note: 'ok' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ code: 'Xy90z', note: 'ok' });
  });
});
