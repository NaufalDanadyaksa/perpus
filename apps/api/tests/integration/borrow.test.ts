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

describe('Borrow transaction & concurrency integration (POST /api/loans/borrow)', () => {
  const app = createApp();

  it('borrows 2 copies atomically, shifts Sunday dueDate to Monday, creates sequential loanCodes, notification, and audit', async () => {
    // Minggu 2026-12-06 + 7 = Minggu 2026-12-13 (tutup) → geser ke Senin 2026-12-14
    freezeDate('2026-12-06', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { book: b1, copies: c1 } = await createBookWithCopies(2, { title: 'Buku Pertama' });
    const { copies: c2 } = await createBookWithCopies(1, { title: 'Buku Kedua' });
    const copy1 = c1[0];
    const copy2 = c2[0];
    if (!copy1 || !copy2) throw new Error('Copies tidak tersedia');

    const res = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({
        memberId: member.id,
        bookCopyIds: [copy1.id, copy2.id],
      });

    expect(res.status).toBe(201);
    const loans = (res.body as { data: Array<{ loanCode: string; dueDate: string }> }).data;
    expect(loans).toHaveLength(2);
    expect(loans[0]?.loanCode).toBe('LN-20261206-0001');
    expect(loans[1]?.loanCode).toBe('LN-20261206-0002');
    expect(loans[0]?.dueDate).toBe('2026-12-14');

    // Eksemplar berubah ke BORROWED dan availableCopies buku pertama berkurang dari 2 ke 1
    const availCount = await prisma.bookCopy.count({
      where: { bookId: b1.id, status: 'AVAILABLE' },
    });
    expect(availCount).toBe(1);

    // Notifikasi LOAN_CREATED & Audit LOAN_BORROW tercatat
    const [notifCount, audit] = await Promise.all([
      prisma.notification.count({ where: { userId: member.id, type: 'LOAN_CREATED' } }),
      prisma.auditLog.findFirst({ where: { actorId: staff.user.id, action: 'LOAN_BORROW' } }),
    ]);
    expect(notifCount).toBe(1);
    expect(audit).not.toBeNull();
  });

  it('blocks suspended, unpaid-fine, overdue, full-quota, damaged-copy, and duplicate-title borrows with specific codes', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { copies: goodCopies } = await createBookWithCopies(3, { title: 'Judul Umum' });
    const { copies: damagedCopies } = await createBookWithCopies(1, {
      title: 'Judul Rusak',
      copyStatus: 'DAMAGED',
    });
    const goodCopy0 = goodCopies[0];
    const goodCopy1 = goodCopies[1];
    const damagedCopy = damagedCopies[0];
    if (!goodCopy0 || !goodCopy1 || !damagedCopy) throw new Error('Copies tidak tersedia');

    // 1. Member SUSPENDED
    const { user: suspended } = await createMember({
      status: 'SUSPENDED',
      suspendedReason: 'Pelanggaran berat',
    });
    const suspRes = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: suspended.id, bookCopyIds: [goodCopy0.id] });
    expect(suspRes.status).toBe(422);
    expect(suspRes.body).toMatchObject({ error: { code: 'MEMBER_SUSPENDED' } });

    // 2. Member punya denda UNPAID
    const { user: finedMember } = await createMember();
    const { copies: histCopies } = await createBookWithCopies(1);
    const histCopy = histCopies[0];
    if (!histCopy) throw new Error('Copy tidak tersedia');
    const returnedLoan = await createLoan({
      memberId: finedMember.id,
      bookCopyId: histCopy.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    await createFine({ loanId: returnedLoan.id, memberId: finedMember.id, amount: 6000 });

    const fineRes = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: finedMember.id, bookCopyIds: [goodCopy0.id] });
    expect(fineRes.status).toBe(422);
    expect(fineRes.body).toMatchObject({ error: { code: 'MEMBER_HAS_UNPAID_FINES' } });

    // 3. Member punya pinjaman OVERDUE
    const { user: overdueMember } = await createMember();
    const { copies: odCopies } = await createBookWithCopies(1);
    const odCopy = odCopies[0];
    if (!odCopy) throw new Error('Copy tidak tersedia');
    await createLoan({
      memberId: overdueMember.id,
      bookCopyId: odCopy.id,
      status: 'BORROWED',
      dueDate: '2026-12-12',
    });

    const odRes = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: overdueMember.id, bookCopyIds: [goodCopy0.id] });
    expect(odRes.status).toBe(422);
    expect(odRes.body).toMatchObject({ error: { code: 'MEMBER_HAS_OVERDUE_LOANS' } });

    // 4. Eksemplar DAMAGED → 409 dengan pesan rusak
    const { user: cleanMember } = await createMember();
    const dmgRes = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: cleanMember.id, bookCopyIds: [damagedCopy.id] });
    expect(dmgRes.status).toBe(409);
    expect(dmgRes.body).toMatchObject({ error: { code: 'COPY_NOT_AVAILABLE' } });
    expect((dmgRes.body as { error: { message: string } }).error.message).toContain('rusak');

    // 5. 2 eksemplar judul sama dalam 1 request → 422 DUPLICATE_TITLE_LOAN
    const dupInReq = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: cleanMember.id, bookCopyIds: [goodCopy0.id, goodCopy1.id] });
    expect(dupInReq.status).toBe(422);
    expect(dupInReq.body).toMatchObject({ error: { code: 'DUPLICATE_TITLE_LOAN' } });

    // 6. Pinjam 1 berhasil, lalu pinjam eksemplar lain dari judul yang sama → 422 DUPLICATE_TITLE_LOAN
    const firstBorrow = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: cleanMember.id, bookCopyIds: [goodCopy0.id] });
    expect(firstBorrow.status).toBe(201);

    const dupExisting = await request(app)
      .post('/api/loans/borrow')
      .set(authHeader(staff.accessToken))
      .send({ memberId: cleanMember.id, bookCopyIds: [goodCopy1.id] });
    expect(dupExisting.status).toBe(422);
    expect(dupExisting.body).toMatchObject({ error: { code: 'DUPLICATE_TITLE_LOAN' } });
  });

  it('prevents double-borrowing the same copy under parallel requests (1 succeeds, 1 fails 409)', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: m1 } = await createMember();
    const { user: m2 } = await createMember();
    const { copies } = await createBookWithCopies(1, { title: 'Buku Rebutan' });
    const sharedCopy = copies[0];
    if (!sharedCopy) throw new Error('Copy tidak tersedia');

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/loans/borrow')
        .set(authHeader(staff.accessToken))
        .send({ memberId: m1.id, bookCopyIds: [sharedCopy.id] }),
      request(app)
        .post('/api/loans/borrow')
        .set(authHeader(staff.accessToken))
        .send({ memberId: m2.id, bookCopyIds: [sharedCopy.id] }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const activeLoansCount = await prisma.loan.count({
      where: { bookCopyId: sharedCopy.id, status: 'BORROWED' },
    });
    expect(activeLoansCount).toBe(1);
  });

  it('prevents exceeding member quota under parallel requests (FOR UPDATE serialization)', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();

    // Isi 2 pinjaman aktif (kuota default = 3 → sisa tepat 1)
    const { copies: existing1 } = await createBookWithCopies(1);
    const { copies: existing2 } = await createBookWithCopies(1);
    const { copies: target1 } = await createBookWithCopies(1);
    const { copies: target2 } = await createBookWithCopies(1);
    if (!existing1[0] || !existing2[0] || !target1[0] || !target2[0]) {
      throw new Error('Copies tidak tersedia');
    }

    await createLoan({ memberId: member.id, bookCopyId: existing1[0].id, dueDate: '2026-12-22' });
    await createLoan({ memberId: member.id, bookCopyId: existing2[0].id, dueDate: '2026-12-22' });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/loans/borrow')
        .set(authHeader(staff.accessToken))
        .send({ memberId: member.id, bookCopyIds: [target1[0].id] }),
      request(app)
        .post('/api/loans/borrow')
        .set(authHeader(staff.accessToken))
        .send({ memberId: member.id, bookCopyIds: [target2[0].id] }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 422]);

    const activeCount = await prisma.loan.count({
      where: { memberId: member.id, status: 'BORROWED' },
    });
    expect(activeCount).toBe(3);
  });
});
