import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';

describe('Settings module integration (/api/settings)', () => {
  const app = createApp();
  const originalAiApiKey = env.AI_API_KEY;
  const originalAiModel = env.AI_MODEL;

  afterEach(() => {
    env.AI_API_KEY = originalAiApiKey;
    env.AI_MODEL = originalAiModel;
  });

  it('returns only public settings for guests and members (hides damaged/lost defaults and aiChatEnabled)', async () => {
    const guestRes = await request(app).get('/api/settings');
    expect(guestRes.status).toBe(200);
    const guestData = (guestRes.body as { data: Record<string, unknown> }).data;
    expect(guestData['libraryName']).toBe('Perpustakaan Digital');
    expect(guestData['maxBooksPerMember']).toBe(3);
    expect(guestData['damagedFineDefault']).toBeUndefined();
    expect(guestData['lostFineDefault']).toBeUndefined();
    expect(guestData['aiChatEnabled']).toBeUndefined();

    const member = await loginAs('MEMBER');
    const memberRes = await request(app).get('/api/settings').set(authHeader(member.accessToken));
    expect(memberRes.status).toBe(200);
    const memberData = (memberRes.body as { data: Record<string, unknown> }).data;
    expect(memberData['damagedFineDefault']).toBeUndefined();
    expect(memberData['aiChatEnabled']).toBeUndefined();
  });

  it('returns full settings for STAFF/ADMIN and blocks STAFF/MEMBER from PUT /settings (403)', async () => {
    const staff = await loginAs('STAFF');

    const staffGet = await request(app).get('/api/settings').set(authHeader(staff.accessToken));
    expect(staffGet.status).toBe(200);
    expect(staffGet.body).toMatchObject({
      success: true,
      data: {
        damagedFineDefault: 25000,
        lostFineDefault: 75000,
        aiChatEnabled: false,
      },
    });

    const staffPut = await request(app)
      .put('/api/settings')
      .set(authHeader(staff.accessToken))
      .send({ aiChatEnabled: true });
    expect(staffPut.status).toBe(403);
    expect(staffPut.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const member = await loginAs('MEMBER');
    const memberPut = await request(app)
      .put('/api/settings')
      .set(authHeader(member.accessToken))
      .send({ aiChatEnabled: true });
    expect(memberPut.status).toBe(403);
    expect(memberPut.body).toMatchObject({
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

  it('guards aiChatEnabled activation behind AI config (422) while always allowing deactivation', async () => {
    const admin = await loginAs('ADMIN');
    env.AI_API_KEY = '';

    const unconfiguredEnable = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({ aiChatEnabled: true });
    expect(unconfiguredEnable.status).toBe(422);
    expect(unconfiguredEnable.body).toMatchObject({
      success: false,
      error: { code: 'AI_NOT_CONFIGURED' },
    });

    const unconfiguredDisable = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({ aiChatEnabled: false });
    expect(unconfiguredDisable.status).toBe(200);
    expect(unconfiguredDisable.body).toMatchObject({
      success: true,
      data: { aiChatEnabled: false },
    });

    env.AI_API_KEY = 'test-ai-api-key';
    env.AI_MODEL = 'gemini-2.5-flash';

    const configuredEnable = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({ aiChatEnabled: true });
    expect(configuredEnable.status).toBe(200);
    expect(configuredEnable.body).toMatchObject({
      success: true,
      data: { aiChatEnabled: true },
    });

    const adminGet = await request(app).get('/api/settings').set(authHeader(admin.accessToken));
    expect(adminGet.status).toBe(200);
    expect(adminGet.body).toMatchObject({
      success: true,
      data: { aiChatEnabled: true },
    });

    const audit = await prisma.auditLog.findFirst({
      where: { actorId: admin.user.id, action: 'SETTINGS_UPDATE' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit?.metadata).toEqual({
      before: { aiChatEnabled: false },
      after: { aiChatEnabled: true },
    });

    env.AI_API_KEY = '';
    const disableAfterUnconfigure = await request(app)
      .put('/api/settings')
      .set(authHeader(admin.accessToken))
      .send({ aiChatEnabled: false });
    expect(disableAfterUnconfigure.status).toBe(200);
    expect(disableAfterUnconfigure.body).toMatchObject({
      success: true,
      data: { aiChatEnabled: false },
    });
  });
});
