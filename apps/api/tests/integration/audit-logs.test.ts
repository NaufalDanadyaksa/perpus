import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createMember } from '../helpers/factories.js';

describe('Audit Logs module integration (/api/audit-logs)', () => {
  const app = createApp();

  it('forbids STAFF and MEMBER from accessing /api/audit-logs (403)', async () => {
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');

    const staffRes = await request(app).get('/api/audit-logs').set(authHeader(staff.accessToken));
    expect(staffRes.status).toBe(403);
    expect(staffRes.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const memberRes = await request(app).get('/api/audit-logs').set(authHeader(member.accessToken));
    expect(memberRes.status).toBe(403);
  });

  it('records suspend action and allows ADMIN to filter by action=USER_STATUS_CHANGE with actor info', async () => {
    const admin = await loginAs('ADMIN');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();

    const suspendRes = await request(app)
      .patch(`/api/users/${member.id}/status`)
      .set(authHeader(staff.accessToken))
      .send({
        status: 'SUSPENDED',
        reason: 'Audit trail pengujian status',
      });
    expect(suspendRes.status).toBe(200);

    const auditRes = await request(app)
      .get(`/api/audit-logs?action=USER_STATUS_CHANGE&actorId=${staff.user.id}`)
      .set(authHeader(admin.accessToken));

    expect(auditRes.status).toBe(200);
    expect(auditRes.body).toMatchObject({
      success: true,
      data: [
        {
          actorId: staff.user.id,
          actorName: staff.user.name,
          actorRole: 'STAFF',
          action: 'USER_STATUS_CHANGE',
          entityType: 'User',
          entityId: member.id,
          metadata: {
            previousStatus: 'ACTIVE',
            newStatus: 'SUSPENDED',
            reason: 'Audit trail pengujian status',
          },
        },
      ],
      meta: {
        page: 1,
        total: 1,
      },
    });
  });
});
