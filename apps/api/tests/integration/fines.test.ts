import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import { createBookWithCopies, createFine, createLoan } from '../helpers/factories.js';

describe('Fines listing, payment concurrency, waive & receipt integration (/api/fines)', () => {
  const app = createApp();

  it('prevents double payment in parallel, serves PAID receipt, and restores member canBorrow=true', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');
    const otherMember = await loginAs('MEMBER');
    const { copies } = await createBookWithCopies(1, { title: 'Negeri 5 Menara' });
    const copy = copies[0];
    if (!copy || !member.user.memberQrCode) throw new Error('Data uji tidak lengkap');

    const loan = await createLoan({
      memberId: member.user.id,
      bookCopyId: copy.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    const fine = await createFine({
      loanId: loan.id,
      memberId: member.user.id,
      amount: 8000,
      overdueDays: 4,
    });

    // Sebelum bayar: GET /fines untuk member menunjukkan unpaidTotal 8000 & receipt → 409
    const listBefore = await request(app).get('/api/fines').set(authHeader(member.accessToken));
    expect(listBefore.status).toBe(200);
    expect(listBefore.body).toMatchObject({
      success: true,
      data: {
        summary: { unpaidTotal: 8000 },
      },
    });

    const unpaidReceipt = await request(app)
      .get(`/api/fines/${fine.id}/receipt`)
      .set(authHeader(member.accessToken));
    expect(unpaidReceipt.status).toBe(409);
    expect(unpaidReceipt.body).toMatchObject({ error: { code: 'FINE_NOT_PAID' } });

    // Bayar 2× paralel → tepat 1 sukses (200) & 1 gagal (409 FINE_NOT_UNPAID)
    const [p1, p2] = await Promise.all([
      request(app).post(`/api/fines/${fine.id}/pay`).set(authHeader(staff.accessToken)),
      request(app).post(`/api/fines/${fine.id}/pay`).set(authHeader(staff.accessToken)),
    ]);

    const statuses = [p1.status, p2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    // Member pemilik bisa melihat receipt PAID, member lain → 404
    const receiptRes = await request(app)
      .get(`/api/fines/${fine.id}/receipt`)
      .set(authHeader(member.accessToken));
    expect(receiptRes.status).toBe(200);
    expect(receiptRes.body).toMatchObject({
      success: true,
      data: {
        memberName: member.user.name,
        staffName: staff.user.name,
        libraryName: 'Perpustakaan Digital',
        fine: { id: fine.id, status: 'PAID', amount: 8000 },
      },
    });

    const otherReceipt = await request(app)
      .get(`/api/fines/${fine.id}/receipt`)
      .set(authHeader(otherMember.accessToken));
    expect(otherReceipt.status).toBe(404);

    // Setelah semua denda lunas, member kembali canBorrow=true pada QR lookup
    const qrRes = await request(app)
      .get(`/api/qr/${member.user.memberQrCode}`)
      .set(authHeader(staff.accessToken));
    expect(qrRes.status).toBe(200);
    expect(qrRes.body).toMatchObject({
      success: true,
      data: {
        eligibility: { canBorrow: true, unpaidFinesTotal: 0 },
      },
    });
  });

  it('restricts waive to ADMIN with mandatory reason and unlocks member borrow eligibility', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const admin = await loginAs('ADMIN');
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');
    const { copies } = await createBookWithCopies(1);
    const copy = copies[0];
    if (!copy || !member.user.memberQrCode) throw new Error('Data uji tidak lengkap');

    const loan = await createLoan({
      memberId: member.user.id,
      bookCopyId: copy.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    const fine = await createFine({
      loanId: loan.id,
      memberId: member.user.id,
      amount: 10000,
      overdueDays: 5,
    });

    // STAFF tidak boleh waive → 403
    const staffWaive = await request(app)
      .post(`/api/fines/${fine.id}/waive`)
      .set(authHeader(staff.accessToken))
      .send({ reason: 'Keringanan khusus' });
    expect(staffWaive.status).toBe(403);

    // ADMIN tanpa alasan valid → 400
    const noReason = await request(app)
      .post(`/api/fines/${fine.id}/waive`)
      .set(authHeader(admin.accessToken))
      .send({ reason: 'ok' });
    expect(noReason.status).toBe(400);

    // ADMIN waive sukses → WAIVED
    const waiveRes = await request(app)
      .post(`/api/fines/${fine.id}/waive`)
      .set(authHeader(admin.accessToken))
      .send({ reason: 'Member menunjukkan surat keterangan rawat inap' });
    expect(waiveRes.status).toBe(200);
    expect(waiveRes.body).toMatchObject({
      success: true,
      data: {
        id: fine.id,
        status: 'WAIVED',
        waivedReason: 'Member menunjukkan surat keterangan rawat inap',
      },
    });

    // Member kembali bisa meminjam
    const qrRes = await request(app)
      .get(`/api/qr/${member.user.memberQrCode}`)
      .set(authHeader(staff.accessToken));
    expect(qrRes.body).toMatchObject({
      success: true,
      data: { eligibility: { canBorrow: true, unpaidFinesTotal: 0 } },
    });
  });
});
