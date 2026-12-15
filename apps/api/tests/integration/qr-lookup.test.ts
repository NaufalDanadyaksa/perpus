import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

describe('Smart QR Lookup integration (/api/qr/:code)', () => {
  const app = createApp();

  it('enforces strict case-sensitivity (aB12c != Ab12c != AB12C), validates format, and forbids MEMBER', async () => {
    freezeDate('2026-12-14', '10:00:00');
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');

    await prisma.user.update({
      where: { id: member.user.id },
      data: { memberQrCode: 'aB12c' },
    });

    // MEMBER tidak boleh akses /api/qr/:code
    const forbidden = await request(app).get('/api/qr/aB12c').set(authHeader(member.accessToken));
    expect(forbidden.status).toBe(403);

    // Format panjang salah → 400
    const badFormat = await request(app).get('/api/qr/aB1').set(authHeader(staff.accessToken));
    expect(badFormat.status).toBe(400);
    expect(badFormat.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    // Beda huruf besar/kecil → 404 QR_NOT_FOUND
    const wrongCase1 = await request(app).get('/api/qr/Ab12c').set(authHeader(staff.accessToken));
    expect(wrongCase1.status).toBe(404);
    expect(wrongCase1.body).toMatchObject({
      success: false,
      error: { code: 'QR_NOT_FOUND' },
    });

    const wrongCase2 = await request(app).get('/api/qr/AB12C').set(authHeader(staff.accessToken));
    expect(wrongCase2.status).toBe(404);

    // Persis sama → 200 type MEMBER + estimatedDueDate
    const exactRes = await request(app).get('/api/qr/aB12c').set(authHeader(staff.accessToken));
    expect(exactRes.status).toBe(200);
    expect(exactRes.body).toMatchObject({
      success: true,
      data: {
        type: 'MEMBER',
        member: {
          id: member.user.id,
          memberQrCode: 'aB12c',
        },
        eligibility: {
          canBorrow: true,
          remainingQuota: 3,
        },
        estimatedDueDate: '2026-12-21',
      },
    });
  });

  it('reports MEMBER_HAS_OVERDUE_LOANS on member lookup and returns BOOK_COPY with activeLoan', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { book, copies } = await createBookWithCopies(1, { title: 'Laskar Pelangi' });
    const copy = copies[0];
    if (!copy || !member.memberQrCode) throw new Error('Data uji tidak lengkap');

    await createLoan({
      memberId: member.id,
      bookCopyId: copy.id,
      dueDate: '2026-12-10', // terlambat 5 hari
      status: 'BORROWED',
    });

    const memberRes = await request(app)
      .get(`/api/qr/${member.memberQrCode}`)
      .set(authHeader(staff.accessToken));
    expect(memberRes.status).toBe(200);
    expect(memberRes.body).toMatchObject({
      success: true,
      data: {
        type: 'MEMBER',
        eligibility: {
          canBorrow: false,
          hasOverdueLoans: true,
          blockReasons: [{ code: 'MEMBER_HAS_OVERDUE_LOANS' }],
        },
      },
    });

    const copyRes = await request(app)
      .get(`/api/qr/${copy.qrCode}`)
      .set(authHeader(staff.accessToken));
    expect(copyRes.status).toBe(200);
    expect(copyRes.body).toMatchObject({
      success: true,
      data: {
        type: 'BOOK_COPY',
        copy: { id: copy.id, qrCode: copy.qrCode, status: 'BORROWED' },
        book: { id: book.id, title: 'Laskar Pelangi' },
        activeLoan: {
          memberId: member.id,
          dueDate: '2026-12-10',
          isOverdue: true,
        },
      },
    });
  });
});
