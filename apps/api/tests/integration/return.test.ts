import { dateStringToUtcDate } from '@perpus/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

describe('Return preview, confirmation, fines & concurrency integration (/api/loans)', () => {
  const app = createApp();

  it('returns on-time GOOD loan with zero fines and restores copy to AVAILABLE', async () => {
    freezeDate('2026-12-20', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { book, copies } = await createBookWithCopies(1);
    const copy = copies[0];
    if (!copy) throw new Error('Copy tidak tersedia');

    const loan = await createLoan({
      memberId: member.id,
      bookCopyId: copy.id,
      dueDate: '2026-12-22',
    });

    const previewRes = await request(app)
      .get(`/api/loans/return-preview/${copy.qrCode}`)
      .set(authHeader(staff.accessToken));
    expect(previewRes.status).toBe(200);
    expect(previewRes.body).toMatchObject({
      success: true,
      data: { overdueDays: 0, lateFineAmount: 0 },
    });

    const returnRes = await request(app)
      .post(`/api/loans/${loan.id}/return`)
      .set(authHeader(staff.accessToken))
      .send({ condition: 'GOOD', payFinesNow: false });

    expect(returnRes.status).toBe(200);
    expect(returnRes.body).toMatchObject({
      success: true,
      data: {
        totalFineAmount: 0,
        finesCreated: [],
        loan: { status: 'RETURNED', returnCondition: 'GOOD' },
      },
    });

    const avail = await prisma.bookCopy.count({
      where: { bookId: book.id, status: 'AVAILABLE' },
    });
    expect(avail).toBe(1);

    // Preview ulang pada copy yang sudah dikembalikan → 404 NO_ACTIVE_LOAN
    const noActive = await request(app)
      .get(`/api/loans/return-preview/${copy.qrCode}`)
      .set(authHeader(staff.accessToken));
    expect(noActive.status).toBe(404);
    expect(noActive.body).toMatchObject({ error: { code: 'NO_ACTIVE_LOAN' } });
  });

  it('calculates overdue operational days skipping holiday & Sunday (PRD §11.4) and rejects client-supplied lateFine', async () => {
    // Tambah libur 2026-12-25 (Jumat)
    await prisma.holiday.create({
      data: { date: dateStringToUtcDate('2026-12-25'), name: 'Hari Raya Natal' },
    });

    // Due 2026-12-23 (Rabu), kembali 2026-12-26 (Sabtu): 24 buka, 25 libur, 26 buka → 2 hari × 2000 = 4000
    freezeDate('2026-12-26', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { copies } = await createBookWithCopies(1);
    const copy = copies[0];
    if (!copy) throw new Error('Copy tidak tersedia');

    const loan = await createLoan({
      memberId: member.id,
      bookCopyId: copy.id,
      dueDate: '2026-12-23',
    });

    // Klien tidak bisa menyisipkan field lateFine sendiri (.strict())
    const spoofed = await request(app)
      .post(`/api/loans/${loan.id}/return`)
      .set(authHeader(staff.accessToken))
      .send({ condition: 'GOOD', lateFine: 0 });
    expect(spoofed.status).toBe(400);

    const res = await request(app)
      .post(`/api/loans/${loan.id}/return`)
      .set(authHeader(staff.accessToken))
      .send({ condition: 'GOOD', payFinesNow: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: {
        totalFineAmount: 4000,
        paidNow: true,
        finesCreated: [
          {
            type: 'LATE',
            overdueDays: 2,
            amount: 4000,
            status: 'PAID',
          },
        ],
      },
    });
    const receipt = (res.body as { data: { receiptNumber: string } }).data.receiptNumber;
    expect(receipt).toMatch(/^RC-20261226-\d{4}$/);
  });

  it('handles DAMAGED default fine, LOST custom extraFineAmount, non-available stock, and unpaid fine blocking', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { book: b1, copies: c1 } = await createBookWithCopies(1);
    const { book: b2, copies: c2 } = await createBookWithCopies(1);
    if (!c1[0] || !c2[0] || !member.memberQrCode) throw new Error('Data uji tidak lengkap');

    const loanDamaged = await createLoan({
      memberId: member.id,
      bookCopyId: c1[0].id,
      dueDate: '2026-12-20',
    });
    const loanLost = await createLoan({
      memberId: member.id,
      bookCopyId: c2[0].id,
      dueDate: '2026-12-20',
    });

    // DAMAGED tanpa extraFineAmount → default 25.000, payFinesNow=false → UNPAID
    const dmgRes = await request(app)
      .post(`/api/loans/${loanDamaged.id}/return`)
      .set(authHeader(staff.accessToken))
      .send({ condition: 'DAMAGED', notes: 'Halaman robek', payFinesNow: false });
    expect(dmgRes.status).toBe(200);
    expect(dmgRes.body).toMatchObject({
      success: true,
      data: {
        totalFineAmount: 25000,
        paidNow: false,
        finesCreated: [{ type: 'DAMAGED', amount: 25000, status: 'UNPAID' }],
      },
    });

    // LOST dengan extraFineAmount=50.000
    const lostRes = await request(app)
      .post(`/api/loans/${loanLost.id}/return`)
      .set(authHeader(staff.accessToken))
      .send({ condition: 'LOST', extraFineAmount: 50000, payFinesNow: false });
    expect(lostRes.status).toBe(200);
    expect(lostRes.body).toMatchObject({
      success: true,
      data: {
        totalFineAmount: 50000,
        finesCreated: [{ type: 'LOST', amount: 50000, status: 'UNPAID' }],
      },
    });

    // Stok AVAILABLE kedua buku harus tetap 0
    const [avail1, avail2] = await Promise.all([
      prisma.bookCopy.count({ where: { bookId: b1.id, status: 'AVAILABLE' } }),
      prisma.bookCopy.count({ where: { bookId: b2.id, status: 'AVAILABLE' } }),
    ]);
    expect(avail1).toBe(0);
    expect(avail2).toBe(0);

    // Lookup member sekarang terblokir MEMBER_HAS_UNPAID_FINES (total 75.000)
    const lookupRes = await request(app)
      .get(`/api/qr/${member.memberQrCode}`)
      .set(authHeader(staff.accessToken));
    expect(lookupRes.body).toMatchObject({
      success: true,
      data: {
        eligibility: {
          canBorrow: false,
          unpaidFinesTotal: 75000,
          blockReasons: [{ code: 'MEMBER_HAS_UNPAID_FINES' }],
        },
      },
    });
  });

  it('prevents double return under parallel requests (1 succeeds, 1 returns 409 LOAN_ALREADY_RETURNED)', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { copies } = await createBookWithCopies(1);
    const copy = copies[0];
    if (!copy) throw new Error('Copy tidak tersedia');

    const loan = await createLoan({
      memberId: member.id,
      bookCopyId: copy.id,
      dueDate: '2026-12-22',
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/loans/${loan.id}/return`)
        .set(authHeader(staff.accessToken))
        .send({ condition: 'GOOD', payFinesNow: false }),
      request(app)
        .post(`/api/loans/${loan.id}/return`)
        .set(authHeader(staff.accessToken))
        .send({ condition: 'GOOD', payFinesNow: false }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });
});
