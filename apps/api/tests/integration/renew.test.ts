import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import {
  createBookWithCopies,
  createFine,
  createLoan,
  createMember,
} from '../helpers/factories.js';

describe('Loan Renewal, List & Detail integration (/api/loans)', () => {
  const app = createApp();

  it('allows member to renew on exact due date, blocks 2nd renewal, and allows STAFF renewal', async () => {
    // Jatuh tempo 2026-12-14 (Senin), hari ini 2026-12-14 (hari-H → BOLEH perpanjang) → due baru 2026-12-21
    freezeDate('2026-12-14', '10:00:00');
    const member = await loginAs('MEMBER');
    const otherMember = await loginAs('MEMBER');
    const staff = await loginAs('STAFF');

    const { copies } = await createBookWithCopies(1, { title: 'Perahu Kertas' });
    const copy = copies[0];
    if (!copy) throw new Error('Copy tidak tersedia');

    const loan = await createLoan({
      memberId: member.user.id,
      bookCopyId: copy.id,
      dueDate: '2026-12-14',
    });

    // Member lain tidak boleh renew atau melihat detail → 404
    const otherRenew = await request(app)
      .post(`/api/loans/${loan.id}/renew`)
      .set(authHeader(otherMember.accessToken));
    expect(otherRenew.status).toBe(404);

    const otherDetail = await request(app)
      .get(`/api/loans/${loan.id}`)
      .set(authHeader(otherMember.accessToken));
    expect(otherDetail.status).toBe(404);

    // Member pemilik renew pada hari-H → 200
    const renew1 = await request(app)
      .post(`/api/loans/${loan.id}/renew`)
      .set(authHeader(member.accessToken));
    expect(renew1.status).toBe(200);
    expect(renew1.body).toMatchObject({
      success: true,
      data: {
        dueDate: '2026-12-21',
        renewalCount: 1,
      },
    });

    // LoanRenewal & notifikasi LOAN_RENEWED tercatat
    const detailRes = await request(app)
      .get(`/api/loans/${loan.id}`)
      .set(authHeader(member.accessToken));
    expect(detailRes.status).toBe(200);
    expect(detailRes.body).toMatchObject({
      success: true,
      data: {
        renewals: [{ previousDueDate: '2026-12-14', newDueDate: '2026-12-21' }],
      },
    });

    const notifCount = await prisma.notification.count({
      where: { userId: member.user.id, type: 'LOAN_RENEWED' },
    });
    expect(notifCount).toBe(1);

    // Renew ke-2 saat maxRenewals=1 → 422 RENEWAL_LIMIT_REACHED
    const renew2 = await request(app)
      .post(`/api/loans/${loan.id}/renew`)
      .set(authHeader(member.accessToken));
    expect(renew2.status).toBe(422);
    expect(renew2.body).toMatchObject({ error: { code: 'RENEWAL_LIMIT_REACHED' } });

    // STAFF bisa memperpanjang pinjaman member lain (pinjaman baru)
    const { copies: c2 } = await createBookWithCopies(1);
    if (!c2[0]) throw new Error('Copy tidak tersedia');
    const loan2 = await createLoan({
      memberId: member.user.id,
      bookCopyId: c2[0].id,
      dueDate: '2026-12-16',
    });
    const staffRenew = await request(app)
      .post(`/api/loans/${loan2.id}/renew`)
      .set(authHeader(staff.accessToken));
    expect(staffRenew.status).toBe(200);
    expect(staffRenew.body).toMatchObject({
      success: true,
      data: { dueDate: '2026-12-23', renewalCount: 1 },
    });
  });

  it('blocks renewal when loan is overdue, member has unpaid fines, another loan is overdue, or member is suspended', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');

    // 1. Loan sudah overdue → LOAN_OVERDUE_CANNOT_RENEW
    const m1 = await loginAs('MEMBER');
    const { copies: c1 } = await createBookWithCopies(1);
    if (!c1[0]) throw new Error('Copy tidak tersedia');
    const overdueLoan = await createLoan({
      memberId: m1.user.id,
      bookCopyId: c1[0].id,
      dueDate: '2026-12-14',
    });
    const r1 = await request(app)
      .post(`/api/loans/${overdueLoan.id}/renew`)
      .set(authHeader(m1.accessToken));
    expect(r1.status).toBe(422);
    expect(r1.body).toMatchObject({ error: { code: 'LOAN_OVERDUE_CANNOT_RENEW' } });

    // 2. Punya denda UNPAID → MEMBER_HAS_UNPAID_FINES
    const m2 = await loginAs('MEMBER');
    const { copies: c2 } = await createBookWithCopies(2);
    if (!c2[0] || !c2[1]) throw new Error('Copies tidak tersedia');
    const oldLoan = await createLoan({
      memberId: m2.user.id,
      bookCopyId: c2[0].id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    await createFine({ loanId: oldLoan.id, memberId: m2.user.id, amount: 4000 });
    const activeLoan2 = await createLoan({
      memberId: m2.user.id,
      bookCopyId: c2[1].id,
      dueDate: '2026-12-20',
    });
    const r2 = await request(app)
      .post(`/api/loans/${activeLoan2.id}/renew`)
      .set(authHeader(m2.accessToken));
    expect(r2.status).toBe(422);
    expect(r2.body).toMatchObject({ error: { code: 'MEMBER_HAS_UNPAID_FINES' } });

    // 3. Punya loan LAIN yang overdue → MEMBER_HAS_OVERDUE_LOANS
    const m3 = await loginAs('MEMBER');
    const { copies: c3a } = await createBookWithCopies(1);
    const { copies: c3b } = await createBookWithCopies(1);
    if (!c3a[0] || !c3b[0]) throw new Error('Copies tidak tersedia');
    await createLoan({ memberId: m3.user.id, bookCopyId: c3a[0].id, dueDate: '2026-12-10' });
    const goodLoan3 = await createLoan({
      memberId: m3.user.id,
      bookCopyId: c3b[0].id,
      dueDate: '2026-12-20',
    });
    const r3 = await request(app)
      .post(`/api/loans/${goodLoan3.id}/renew`)
      .set(authHeader(m3.accessToken));
    expect(r3.status).toBe(422);
    expect(r3.body).toMatchObject({ error: { code: 'MEMBER_HAS_OVERDUE_LOANS' } });

    // 4. Member SUSPENDED → MEMBER_SUSPENDED
    const m4 = await loginAs('MEMBER', {
      status: 'SUSPENDED',
      suspendedReason: 'Sedang ditangguhkan',
    });
    const { copies: c4 } = await createBookWithCopies(1);
    if (!c4[0]) throw new Error('Copy tidak tersedia');
    const loan4 = await createLoan({
      memberId: m4.user.id,
      bookCopyId: c4[0].id,
      dueDate: '2026-12-20',
    });
    const r4 = await request(app)
      .post(`/api/loans/${loan4.id}/renew`)
      .set(authHeader(staff.accessToken));
    expect(r4.status).toBe(422);
    expect(r4.body).toMatchObject({ error: { code: 'MEMBER_SUSPENDED' } });
  });

  it('scopes GET /loans to own loans for MEMBER and accurately filters overdue=true', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const m1 = await loginAs('MEMBER');
    const { user: m2 } = await createMember();

    const { copies: c1 } = await createBookWithCopies(1);
    const { copies: c2 } = await createBookWithCopies(1);
    if (!c1[0] || !c2[0]) throw new Error('Copies tidak tersedia');

    await createLoan({ memberId: m1.user.id, bookCopyId: c1[0].id, dueDate: '2026-12-20' });
    const overdueM2 = await createLoan({
      memberId: m2.id,
      bookCopyId: c2[0].id,
      dueDate: '2026-12-12',
    });

    // MEMBER kirim memberId milik orang lain tetap hanya melihat miliknya sendiri
    const m1List = await request(app)
      .get(`/api/loans?memberId=${m2.id}`)
      .set(authHeader(m1.accessToken));
    expect(m1List.status).toBe(200);
    const m1Items = (m1List.body as { data: Array<{ memberId: string }> }).data;
    expect(m1Items).toHaveLength(1);
    expect(m1Items[0]?.memberId).toBe(m1.user.id);

    // STAFF filter overdue=true hanya memuat pinjaman terlambat
    const overdueList = await request(app)
      .get('/api/loans?overdue=true')
      .set(authHeader(staff.accessToken));
    expect(overdueList.status).toBe(200);
    const odItems = (overdueList.body as { data: Array<{ id: string; isOverdue: boolean }> }).data;
    expect(odItems.some((l) => l.id === overdueM2.id && l.isOverdue)).toBe(true);
    expect(odItems.every((l) => l.isOverdue)).toBe(true);
  });
});
