import fs from 'node:fs/promises';
import path from 'node:path';
import { QR_CODE_REGEX } from '@perpus/shared';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, resolveAvatarUploadDir } from '../../src/app.js';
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

  it('validates, uploads, replaces, serves, and deletes profile avatar via /api/auth/me/avatar', async () => {
    // Tanpa token → 401
    const unauthRes = await request(app).put('/api/auth/me/avatar');
    expect(unauthRes.status).toBe(401);

    const { user: member, plainPassword } = await createMember();
    const loginRes = await request(app).post('/api/auth/login').send({
      email: member.email,
      password: plainPassword,
    });
    const token = (loginRes.body as { data: { accessToken: string } }).data.accessToken;

    // Tanpa file → 400 BAD_REQUEST
    const missingFile = await request(app)
      .put('/api/auth/me/avatar')
      .set(authHeader(token));
    expect(missingFile.status).toBe(400);
    expect(missingFile.body).toMatchObject({
      success: false,
      error: { code: 'BAD_REQUEST' },
    });

    // Format .gif ditolak → 400 INVALID_FILE_TYPE
    const badType = await request(app)
      .put('/api/auth/me/avatar')
      .set(authHeader(token))
      .attach('avatar', Buffer.from('GIF89a'), { filename: 'foto.gif', contentType: 'image/gif' });
    expect(badType.status).toBe(400);
    expect(badType.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_FILE_TYPE' },
    });

    // Ukuran > 2 MB ditolak → 413 FILE_TOO_LARGE
    const largeBuffer = Buffer.alloc(3 * 1024 * 1024, 1);
    const tooLarge = await request(app)
      .put('/api/auth/me/avatar')
      .set(authHeader(token))
      .attach('avatar', largeBuffer, { filename: 'besar.png', contentType: 'image/png' });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body).toMatchObject({
      success: false,
      error: { code: 'FILE_TOO_LARGE' },
    });

    // Upload .png valid → 200 & tersedia di /auth/me dan /uploads/avatars/
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const upload1 = await request(app)
      .put('/api/auth/me/avatar')
      .set(authHeader(token))
      .attach('avatar', pngBytes, { filename: 'profil.png', contentType: 'image/png' });
    expect(upload1.status).toBe(200);
    const firstUrl = (upload1.body as { data: { user: { avatarUrl: string | null } } }).data.user
      .avatarUrl;
    expect(firstUrl).toMatch(/^\/uploads\/avatars\/[0-9a-f-]+\.png$/);

    const firstFilePath = path.join(
      resolveAvatarUploadDir(),
      (firstUrl ?? '').replace('/uploads/avatars/', ''),
    );
    await expect(fs.stat(firstFilePath)).resolves.toBeDefined();

    // GET /api/auth/me mengembalikan avatarUrl pada user dan memberCard
    const meRes = await request(app).get('/api/auth/me').set(authHeader(token));
    expect(meRes.status).toBe(200);
    expect(meRes.body).toMatchObject({
      success: true,
      data: {
        user: { avatarUrl: firstUrl },
        memberCard: { avatarUrl: firstUrl },
      },
    });

    // Static serving /uploads/avatars/<file>
    const staticRes = await request(app).get(firstUrl ?? '');
    expect(staticRes.status).toBe(200);

    // Upload kedua (.webp) menggantikan & menghapus file pertama dari disk
    const upload2 = await request(app)
      .put('/api/auth/me/avatar')
      .set(authHeader(token))
      .attach('avatar', Buffer.from('RIFF\x00\x00\x00\x00WEBP'), {
        filename: 'baru.webp',
        contentType: 'image/webp',
      });
    expect(upload2.status).toBe(200);
    const secondUrl = (upload2.body as { data: { user: { avatarUrl: string | null } } }).data.user
      .avatarUrl;
    expect(secondUrl).toMatch(/^\/uploads\/avatars\/[0-9a-f-]+\.webp$/);
    expect(secondUrl).not.toBe(firstUrl);

    const secondFilePath = path.join(
      resolveAvatarUploadDir(),
      (secondUrl ?? '').replace('/uploads/avatars/', ''),
    );
    await expect(fs.stat(firstFilePath)).rejects.toThrow();
    await expect(fs.stat(secondFilePath)).resolves.toBeDefined();

    // DELETE /api/auth/me/avatar → avatarUrl kembali null & file dihapus dari disk
    const deleteRes = await request(app)
      .delete('/api/auth/me/avatar')
      .set(authHeader(token));
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body).toMatchObject({
      success: true,
      data: {
        user: { avatarUrl: null },
      },
    });
    await expect(fs.stat(secondFilePath)).rejects.toThrow();
  });
});
