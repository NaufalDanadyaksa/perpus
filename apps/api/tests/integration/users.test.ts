import { QR_CODE_REGEX } from '@perpus/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

describe('Users module integration (/api/users)', () => {
  const app = createApp();

  it('forces STAFF list to MEMBER role even if role=ADMIN is requested, and never returns passwordHash', async () => {
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember({ name: 'Anggota Satu' });

    const res = await request(app).get('/api/users?role=ADMIN').set(authHeader(staff.accessToken));

    expect(res.status).toBe(200);
    const items = (res.body as { data: Array<Record<string, unknown>> }).data;
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items.every((item) => item['role'] === 'MEMBER')).toBe(true);
    expect(items.some((item) => item['id'] === member.id)).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('prevents STAFF from creating STAFF/ADMIN accounts (403) while allowing MEMBER creation with QR', async () => {
    const staff = await loginAs('STAFF');

    const forbidden = await request(app)
      .post('/api/users')
      .set(authHeader(staff.accessToken))
      .send({
        name: 'Calon Petugas',
        email: 'calon-staff@perpus.local',
        password: 'Password123',
        role: 'STAFF',
      });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    const created = await request(app).post('/api/users').set(authHeader(staff.accessToken)).send({
      name: 'Member Counter',
      email: 'member-counter@perpus.local',
      password: 'Password123',
      role: 'MEMBER',
    });
    expect(created.status).toBe(201);
    expect((created.body as { data: { memberQrCode: string } }).data.memberQrCode).toMatch(
      QR_CODE_REGEX,
    );
  });

  it('hides non-member detail from STAFF (404) and allows ADMIN full access with stats', async () => {
    const admin = await loginAs('ADMIN');
    const staff = await loginAs('STAFF');

    const staffViewAdmin = await request(app)
      .get(`/api/users/${admin.user.id}`)
      .set(authHeader(staff.accessToken));
    expect(staffViewAdmin.status).toBe(404);

    const adminViewSelf = await request(app)
      .get(`/api/users/${admin.user.id}`)
      .set(authHeader(admin.accessToken));
    expect(adminViewSelf.status).toBe(200);
    expect(adminViewSelf.body).toMatchObject({
      success: true,
      data: {
        id: admin.user.id,
        stats: { activeLoans: 0, totalLoans: 0, unpaidFinesTotal: 0 },
      },
    });
  });

  it('suspends a member, revokes all refresh tokens, creates ACCOUNT_STATUS notification, and records audit', async () => {
    const staff = await loginAs('STAFF');
    const memberSession = await loginAs('MEMBER');

    const suspendRes = await request(app)
      .patch(`/api/users/${memberSession.user.id}/status`)
      .set(authHeader(staff.accessToken))
      .send({
        status: 'SUSPENDED',
        reason: 'Buku rusak berulang kali tanpa laporan',
      });

    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body).toMatchObject({
      success: true,
      data: {
        id: memberSession.user.id,
        status: 'SUSPENDED',
        suspendedReason: 'Buku rusak berulang kali tanpa laporan',
      },
    });

    // Refresh token member yang sudah disuspend harus langsung ditolak
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', memberSession.cookie);
    expect(refreshRes.status).toBe(401);

    // Notifikasi ACCOUNT_STATUS harus tercipta
    const notifCount = await prisma.notification.count({
      where: { userId: memberSession.user.id, type: 'ACCOUNT_STATUS' },
    });
    expect(notifCount).toBe(1);

    // Audit log USER_STATUS_CHANGE harus tercipta
    const auditCount = await prisma.auditLog.count({
      where: {
        actorId: staff.user.id,
        action: 'USER_STATUS_CHANGE',
        entityId: memberSession.user.id,
      },
    });
    expect(auditCount).toBe(1);
  });

  it('blocks deleting a user with loan history (409 USER_HAS_HISTORY) and allows deleting clean user by ADMIN', async () => {
    const admin = await loginAs('ADMIN');
    const { user: memberWithLoan } = await createMember();
    const { copies } = await createBookWithCopies(1);
    const firstCopy = copies[0];
    expect(firstCopy).toBeDefined();
    if (!firstCopy) return;

    await createLoan({
      memberId: memberWithLoan.id,
      bookCopyId: firstCopy.id,
      dueDate: '2026-12-22',
    });

    const blocked = await request(app)
      .delete(`/api/users/${memberWithLoan.id}`)
      .set(authHeader(admin.accessToken));
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({
      success: false,
      error: { code: 'USER_HAS_HISTORY' },
    });

    const { user: cleanMember } = await createMember();
    const deleted = await request(app)
      .delete(`/api/users/${cleanMember.id}`)
      .set(authHeader(admin.accessToken));
    expect(deleted.status).toBe(200);
  });

  it('searches memberQrCode strictly case-sensitively (aB12c != AB12C)', async () => {
    const admin = await loginAs('ADMIN');
    const { user: member } = await createMember({ name: 'Target QR Unik' });

    // Set QR deterministik campuran huruf besar/kecil langsung di DB test
    await prisma.user.update({
      where: { id: member.id },
      data: { memberQrCode: 'aB12c' },
    });

    const exactRes = await request(app)
      .get('/api/users?search=aB12c')
      .set(authHeader(admin.accessToken));
    expect(exactRes.status).toBe(200);
    const exactItems = (exactRes.body as { data: Array<{ id: string }> }).data;
    expect(exactItems.some((item) => item.id === member.id)).toBe(true);

    const wrongCaseRes = await request(app)
      .get('/api/users?search=AB12C')
      .set(authHeader(admin.accessToken));
    expect(wrongCaseRes.status).toBe(200);
    const wrongCaseItems = (wrongCaseRes.body as { data: Array<{ id: string }> }).data;
    expect(wrongCaseItems.some((item) => item.id === member.id)).toBe(false);
  });
});
