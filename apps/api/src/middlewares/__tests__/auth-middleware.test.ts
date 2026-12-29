import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { env } from '../../config/env.js';
import { authenticate, authenticateIfPresent, optionalAuth } from '../authenticate.js';
import { errorHandler } from '../error-handler.js';
import { requireRole } from '../require-role.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function createAuthTestApp(): express.Express {
  const app = express();

  app.get('/protected', authenticate, (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/admin-only', authenticate, requireRole('ADMIN'), (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/public-personalized', optionalAuth, (req, res) => {
    res.json({ user: req.user ?? null });
  });

  app.get('/chat-auth', authenticateIfPresent, (req, res) => {
    res.json({ user: req.user ?? null });
  });

  app.use(errorHandler);
  return app;
}

describe('authenticate, optionalAuth & requireRole middlewares', () => {
  const app = createAuthTestApp();

  it('returns 401 UNAUTHENTICATED when Authorization header is missing', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHENTICATED' },
    });
  });

  it('returns 401 TOKEN_EXPIRED when JWT is expired', async () => {
    const expiredToken = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: -10,
    });

    const res = await request(app).get('/protected').set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_EXPIRED' },
    });
  });

  it('attaches req.user for valid HS256 token and enforces requireRole', async () => {
    const memberToken = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: '15m',
    });

    const okRes = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ user: { id: USER_ID, role: 'MEMBER' } });

    const forbiddenRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const adminToken = jwt.sign({ role: 'ADMIN' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: '15m',
    });
    const adminRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ user: { id: USER_ID, role: 'ADMIN' } });
  });

  it('allows guest and ignores invalid tokens on optionalAuth routes', async () => {
    const guestRes = await request(app).get('/public-personalized');
    expect(guestRes.status).toBe(200);
    expect(guestRes.body).toEqual({ user: null });

    const invalidRes = await request(app)
      .get('/public-personalized')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body).toEqual({ user: null });

    const validToken = jwt.sign({ role: 'STAFF' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: '15m',
    });
    const authRes = await request(app)
      .get('/public-personalized')
      .set('Authorization', `Bearer ${validToken}`);
    expect(authRes.status).toBe(200);
    expect(authRes.body).toEqual({ user: { id: USER_ID, role: 'STAFF' } });
  });

  it('handles authenticateIfPresent: allows guest, attaches valid user, rejects expired/invalid with 401', async () => {
    const guestRes = await request(app).get('/chat-auth');
    expect(guestRes.status).toBe(200);
    expect(guestRes.body).toEqual({ user: null });

    const validToken = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: '15m',
    });
    const validRes = await request(app)
      .get('/chat-auth')
      .set('Authorization', `Bearer ${validToken}`);
    expect(validRes.status).toBe(200);
    expect(validRes.body).toEqual({ user: { id: USER_ID, role: 'MEMBER' } });

    const expiredToken = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      expiresIn: -10,
    });
    const expiredRes = await request(app)
      .get('/chat-auth')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_EXPIRED' },
    });

    const invalidRes = await request(app)
      .get('/chat-auth')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidRes.status).toBe(401);
    expect(invalidRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_INVALID' },
    });

    const malformedRes = await request(app).get('/chat-auth').set('Authorization', 'Basic abc123');
    expect(malformedRes.status).toBe(401);
    expect(malformedRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_INVALID' },
    });
  });
});
