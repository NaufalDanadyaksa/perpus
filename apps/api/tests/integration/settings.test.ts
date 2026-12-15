import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';

describe('Settings module integration (/api/settings)', () => {
  const app = createApp();

  it('returns only public settings for guests and members (hides damaged/lost defaults)', async () => {
    const guestRes = await request(app).get('/api/settings');
    expect(guestRes.status).toBe(200);
    const guestData = (guestRes.body as { data: Record<string, unknown> }).data;
    expect(guestData['libraryName']).toBe('Perpustakaan Digital');
    expect(guestData['maxBooksPerMember']).toBe(3);
    expect(guestData['damagedFineDefault']).toBeUndefined();
    expect(guestData['lostFineDefault']).toBeUndefined();

    const member = await loginAs('MEMBER');
    const memberRes = await request(app).get('/api/settings').set(authHeader(member.accessToken));
    expect(memberRes.status).toBe(200);
    const memberData = (memberRes.body as { data: Record<string, unknown> }).data;
    expect(memberData['damagedFineDefault']).toBeUndefined();
  });

  it('returns full settings for STAFF/ADMIN and blocks STAFF from PUT /settings (403)', async () => {
    const staff = await loginAs('STAFF');

    const staffGet = await request(app).get('/api/settings').set(authHeader(staff.accessToken));
    expect(staffGet.status).toBe(200);
    expect(staffGet.body).toMatchObject({
      success: true,
      data: {
        damagedFineDefault: 25000,
        lostFineDefault: 75000,
      },
    });

    const staffPut = await request(app)
      .put('/api/settings')
      .set(authHeader(staff.accessToken))
      .send({ maxBooksPerMember: 5 });
    expect(staffPut.status).toBe(403);
    expect(staffPut.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });
  });

  it('allows ADMIN to update settings, records before/after audit log, and rejects negative values', async () => {
    const admin = await loginAs('ADMIN');

    const negativeRes = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({ lateFinePerDay: -1000 });
    expect(negativeRes.status).toBe(400);
    expect(negativeRes.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const updateRes = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({
        maxBooksPerMember: 5,
        libraryName: 'Pustaka Aksara',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body).toMatchObject({
      success: true,
      data: {
        maxBooksPerMember: 5,
        libraryName: 'Pustaka Aksara',
      },
    });

    const verifyGet = await request(app).get('/api/settings');
    expect(verifyGet.body).toMatchObject({
      success: true,
      data: {
        maxBooksPerMember: 5,
        libraryName: 'Pustaka Aksara',
      },
    });

    const audit = await prisma.auditLog.findFirst({
      where: { actorId: admin.user.id, action: 'SETTINGS_UPDATE' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.metadata).toEqual({
      before: { libraryName: 'Perpustakaan Digital', maxBooksPerMember: 3 },
      after: { libraryName: 'Pustaka Aksara', maxBooksPerMember: 5 },
    });
  });
});
