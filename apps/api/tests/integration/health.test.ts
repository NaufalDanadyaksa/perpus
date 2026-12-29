import { QR_CODE_REGEX, SETTING_KEYS } from '@perpus/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { todayLocal } from '../../src/lib/clock.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import {
  createBookWithCopies,
  createFine,
  createLoan,
  createMember,
} from '../helpers/factories.js';

describe('API Health, Error Format & Test Harness Integration', () => {
  const app = createApp();

  it('GET /api/health returns 200 with ok status, db up, and timestamp', async () => {
    freezeDate('2026-12-15', '09:30:00');

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Layanan berjalan normal',
      data: {
        status: 'ok',
        database: 'up',
        timestamp: '2026-12-15T02:30:00.000Z',
      },
    });
    expect(todayLocal()).toBe('2026-12-15');
  });

  it('sets security headers and removes x-powered-by', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('returns 404 standard error shape for unknown endpoints', async () => {
    const res = await request(app).get('/api/endpoint-yang-tidak-ada');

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

  it('returns 400 standard error shape for malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalidJson":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Format data permintaan tidak dapat diproses',
        details: [],
      },
    });
  });

  it('seeds minimum test data and supports factory + auth helpers cleanly', async () => {
    const [settingsCount, hoursCount] = await Promise.all([
      prisma.systemSetting.count(),
      prisma.operatingHour.count(),
    ]);
    expect(settingsCount).toBe(SETTING_KEYS.length);
    expect(hoursCount).toBe(7);

    const adminSession = await loginAs('ADMIN');
    expect(adminSession.user.role).toBe('ADMIN');
    expect(authHeader(adminSession.accessToken)['Authorization']).toMatch(/^Bearer /);
    expect(adminSession.cookie).toMatch(/^refresh_token=/);

    const { user: member } = await createMember();
    expect(member.memberQrCode).toMatch(QR_CODE_REGEX);

    const { copies } = await createBookWithCopies(2);
    expect(copies).toHaveLength(2);
    const firstCopy = copies[0];
    expect(firstCopy).toBeDefined();
    if (!firstCopy) return;
    expect(firstCopy.qrCode).toMatch(QR_CODE_REGEX);

    const loan = await createLoan({
      memberId: member.id,
      bookCopyId: firstCopy.id,
      dueDate: '2026-12-22',
    });
    expect(loan.status).toBe('BORROWED');

    const fine = await createFine({
      loanId: loan.id,
      memberId: member.id,
      amount: 6000,
      overdueDays: 3,
    });
    expect(fine.status).toBe('UNPAID');
    expect(fine.amount).toBe(6000);
  });
});
