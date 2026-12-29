import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';

describe('Notifications API integration (/api/notifications)', () => {
  const app = createApp();

  it('lists notifications with unreadCount, blocks cross-user read (404), and marks single/all as read', async () => {
    const userA = await loginAs('MEMBER');
    const userB = await loginAs('MEMBER');

    const [notifA1, notifA2, notifB1] = await Promise.all([
      prisma.notification.create({
        data: {
          userId: userA.user.id,
          type: 'LOAN_CREATED',
          title: 'Pinjam 1',
          message: 'Pesan 1',
        },
      }),
      prisma.notification.create({
        data: {
          userId: userA.user.id,
          type: 'DUE_REMINDER',
          title: 'Pengingat',
          message: 'Pesan 2',
        },
      }),
      prisma.notification.create({
        data: {
          userId: userB.user.id,
          type: 'SYSTEM',
          title: 'Milik B',
          message: 'Pesan B',
        },
      }),
    ]);

    // Unread count awal userA = 2
    const countRes = await request(app)
      .get('/api/notifications/unread-count')
      .set(authHeader(userA.accessToken));
    expect(countRes.status).toBe(200);
    expect(countRes.body).toMatchObject({ success: true, data: { unreadCount: 2 } });

    // User A tidak boleh menandai notifikasi milik User B → 404
    const crossUser = await request(app)
      .patch(`/api/notifications/${notifB1.id}/read`)
      .set(authHeader(userA.accessToken));
    expect(crossUser.status).toBe(404);

    // Tandai 1 notifikasi userA sudah dibaca → unreadCount = 1
    const markOne = await request(app)
      .patch(`/api/notifications/${notifA1.id}/read`)
      .set(authHeader(userA.accessToken));
    expect(markOne.status).toBe(200);

    const listUnread = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set(authHeader(userA.accessToken));
    expect(listUnread.status).toBe(200);
    expect(listUnread.body).toMatchObject({
      success: true,
      data: {
        unreadCount: 1,
        items: [{ id: notifA2.id, isRead: false }],
      },
    });

    // Tandai semua dibaca → updated = 1, unreadCount = 0
    const readAll = await request(app)
      .patch('/api/notifications/read-all')
      .set(authHeader(userA.accessToken));
    expect(readAll.status).toBe(200);
    expect(readAll.body).toMatchObject({ success: true, data: { updated: 1 } });

    const countAfter = await request(app)
      .get('/api/notifications/unread-count')
      .set(authHeader(userA.accessToken));
    expect(countAfter.body).toMatchObject({ success: true, data: { unreadCount: 0 } });
  });
});
