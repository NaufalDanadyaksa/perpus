import { QR_CODE_REGEX } from '@perpus/shared';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { authHeader } from '../helpers/auth.js';
import { freezeTime } from '../helpers/clock.js';
import { createMember } from '../helpers/factories.js';

function extractRefreshCookie(res: request.Response): string {
  const rawSetCookie: unknown = res.headers['set-cookie'];
  const cookies = Array.isArray(rawSetCookie)
    ? rawSetCookie.filter((v): v is string => typeof v === 'string')
    : typeof rawSetCookie === 'string'
      ? [rawSetCookie]
      : [];
  const found = cookies.find((c) => c.startsWith('refresh_token='));
  if (!found) {
    throw new Error('Cookie refresh_token tidak ditemukan pada Set-Cookie header');
  }
  return found;
}

function cookiePairOnly(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0] ?? '';
}

describe('Auth module integration (/api/auth)', () => {
  const app = createApp();

  it('registers a new member, generates 5-char QR, omits passwordHash, and sets HttpOnly cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Siti Rahma',
      email: 'Siti.Rahma@Perpus.Local',
      password: 'Password123',
      phone: '081234567890',
      address: 'Jl. Merdeka No. 10',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      success: true,
      data: {
        user: {
          name: 'Siti Rahma',
          email: 'siti.rahma@perpus.local',
          role: 'MEMBER',
          status: 'ACTIVE',
        },
      },
    });

    const data = (res.body as { data: { user: Record<string, unknown>; accessToken: string } })
      .data;
    expect(data.user['memberQrCode']).toMatch(QR_CODE_REGEX);
    expect(data.user['passwordHash']).toBeUndefined();
    expect(typeof data.accessToken).toBe('string');

    const setCookie = extractRefreshCookie(res);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/api/auth');
  });

  it('rejects duplicate email regardless of casing with 409 EMAIL_TAKEN', async () => {
    const first = await request(app).post('/api/auth/register').send({
      name: 'User Satu',
      email: 'Duplikat@Example.com',
      password: 'Password123',
    });
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/register').send({
      name: 'User Dua',
      email: 'duplikat@example.com',
      password: 'Password123',
    });
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({
      success: false,
      error: { code: 'EMAIL_TAKEN' },
    });
  });

  it('rejects unknown fields on register (prevents role escalation) with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Hacker',
      email: 'hacker@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('returns generic 401 on wrong credentials and allows SUSPENDED member to login', async () => {
    const wrongEmailRes = await request(app).post('/api/auth/login').send({
      email: 'tidak-terdaftar@example.com',
      password: 'Password123',
    });
    expect(wrongEmailRes.status).toBe(401);
    expect(wrongEmailRes.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' },
    });

    const { user: suspendedMember, plainPassword } = await createMember({
      status: 'SUSPENDED',
      suspendedReason: 'Pelanggaran uji coba',
    });

    const wrongPwRes = await request(app).post('/api/auth/login').send({
      email: suspendedMember.email,
      password: 'WrongPassword999',
    });
    expect(wrongPwRes.status).toBe(401);
    expect(wrongPwRes.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' },
    });

    const suspendedLogin = await request(app).post('/api/auth/login').send({
      email: suspendedMember.email,
      password: plainPassword,
    });
    expect(suspendedLogin.status).toBe(200);
    expect(suspendedLogin.body).toMatchObject({
      success: true,
      data: {
        user: {
          id: suspendedMember.id,
          status: 'SUSPENDED',
        },
      },
    });
  });

  it('rotates refresh token, allows 10s race window as TOKEN_EXPIRED, and revokes all tokens on reuse after 10s', async () => {
    freezeTime('2026-12-15T03:00:00.000Z');

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Rotasi User',
      email: 'rotasi@example.com',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    const cookie1 = cookiePairOnly(extractRefreshCookie(reg));

    // Refresh pertama: berhasil & merotasi token
    const refresh1 = await request(app).post('/api/auth/refresh').set('Cookie', cookie1);
    expect(refresh1.status).toBe(200);
    const cookie2 = cookiePairOnly(extractRefreshCookie(refresh1));
    expect(cookie2).not.toBe(cookie1);

    // Pakai ulang cookie1 dalam <10 detik → 401 TOKEN_EXPIRED (race window), cookie2 tetap hidup
    freezeTime('2026-12-15T03:00:05.000Z');
    const graceRes = await request(app).post('/api/auth/refresh').set('Cookie', cookie1);
    expect(graceRes.status).toBe(401);
    expect(graceRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_EXPIRED' },
    });

    // Pakai ulang cookie1 setelah >10 detik → reuse terdeteksi → revoke SEMUA token user!
    freezeTime('2026-12-15T03:00:15.000Z');
    const reuseRes = await request(app).post('/api/auth/refresh').set('Cookie', cookie1);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHENTICATED' },
    });

    // cookie2 yang sebelumnya valid sekarang harus ikut ditolak karena seluruh sesi direvoke
    const afterRevokeRes = await request(app).post('/api/auth/refresh').set('Cookie', cookie2);
    expect(afterRevokeRes.status).toBe(401);
    expect(afterRevokeRes.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHENTICATED' },
    });
  });

  it('handles logout idempotently and invalidates subsequent refresh', async () => {
    // Logout tanpa cookie tetap 200
    const emptyLogout = await request(app).post('/api/auth/logout');
    expect(emptyLogout.status).toBe(200);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Logout User',
      email: 'logout@example.com',
      password: 'Password123',
    });
    const cookie = cookiePairOnly(extractRefreshCookie(reg));

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refreshAfterLogout.status).toBe(401);
    expect(refreshAfterLogout.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHENTICATED' },
    });
  });

  it('guards /auth/me (missing & expired token), returns memberCard, and updates profile', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const { user: member, plainPassword } = await createMember();
    const expired = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: member.id,
      expiresIn: -5,
    });
    const expiredRes = await request(app).get('/api/auth/me').set(authHeader(expired));
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_EXPIRED' },
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: member.email,
      password: plainPassword,
    });
    const token = (loginRes.body as { data: { accessToken: string } }).data.accessToken;

    const meRes = await request(app).get('/api/auth/me').set(authHeader(token));
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({
      success: true,
      data: {
        user: { id: member.id, email: member.email },
        memberCard: {
          memberQrCode: member.memberQrCode,
          activeLoansCount: 0,
          maxBooksPerMember: 3,
        },
      },
    });

    const patchRes = await request(app)
      .patch('/api/auth/me')
      .set(authHeader(token))
      .send({ name: 'Nama Diperbarui', phone: '089999999999' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body).toMatchObject({
      success: true,
      data: {
        user: { name: 'Nama Diperbarui', phone: '089999999999' },
      },
    });
  });

  it('changes password, revokes previous refresh tokens, and issues a fresh session cookie', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Ganti Password',
      email: 'ganti-pw@example.com',
      password: 'PasswordLama123',
    });
    const oldCookie = cookiePairOnly(extractRefreshCookie(reg));
    const accessToken = (reg.body as { data: { accessToken: string } }).data.accessToken;

    // Password saat ini salah
    const wrongCurrent = await request(app)
      .patch('/api/auth/change-password')
      .set(authHeader(accessToken))
      .send({
        currentPassword: 'SalahPassword123',
        newPassword: 'PasswordBaru123',
      });
    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Password saat ini salah' },
    });

    // Berhasil ubah password
    const okRes = await request(app)
      .patch('/api/auth/change-password')
      .set(authHeader(accessToken))
      .send({
        currentPassword: 'PasswordLama123',
        newPassword: 'PasswordBaru123',
      });
    expect(okRes.status).toBe(200);
    const newCookie = cookiePairOnly(extractRefreshCookie(okRes));

    // Refresh token lama ditolak
    const oldRefresh = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(oldRefresh.status).toBe(401);

    // Refresh token baru valid
    const newRefresh = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
    expect(newRefresh.status).toBe(200);
  });
});
