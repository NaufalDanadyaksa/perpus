import { QR_CODE_REGEX } from '@perpus/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

describe('Copies & Print Labels integration (/api/books/:id/copies, /api/copies)', () => {
  const app = createApp();

  it('bulk creates 100 copies with 100 unique QR codes and zero overlap against memberQrCodes', async () => {
    const staff = await loginAs('STAFF');
    const { user: m1 } = await createMember();
    const { user: m2 } = await createMember();
    const { book } = await createBookWithCopies(0, { title: 'Buku Bulk 100' });

    const res = await request(app)
      .post(`/api/books/${book.id}/copies`)
      .set(authHeader(staff.accessToken))
      .send({ quantity: 100, conditionNotes: 'Pengadaan baru' });

    expect(res.status).toBe(201);
    const created = (res.body as { data: Array<{ id: string; qrCode: string }> }).data;
    expect(created).toHaveLength(100);

    const qrSet = new Set(created.map((c) => c.qrCode));
    expect(qrSet.size).toBe(100);
    for (const qr of qrSet) {
      expect(qr).toMatch(QR_CODE_REGEX);
    }

    expect(qrSet.has(m1.memberQrCode ?? '')).toBe(false);
    expect(qrSet.has(m2.memberQrCode ?? '')).toBe(false);
  });

  it('lists copies with activeLoan info, blocks mutating BORROWED copy (409), and enforces delete rules', async () => {
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember({ name: 'Peminjam Aktif' });
    const { book, copies } = await createBookWithCopies(3);
    const borrowedCopy = copies[0];
    const returnedCopy = copies[1];
    const cleanCopy = copies[2];
    if (!borrowedCopy || !returnedCopy || !cleanCopy) throw new Error('Copies tidak lengkap');

    await createLoan({
      memberId: member.id,
      bookCopyId: borrowedCopy.id,
      status: 'BORROWED',
      dueDate: '2026-12-22',
    });
    await createLoan({
      memberId: member.id,
      bookCopyId: returnedCopy.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });

    // GET /books/:id/copies menyertakan activeLoan untuk eksemplar BORROWED
    const listRes = await request(app)
      .get(`/api/books/${book.id}/copies?status=BORROWED`)
      .set(authHeader(staff.accessToken));
    expect(listRes.status).toBe(200);
    expect(listRes.body).toMatchObject({
      success: true,
      data: [
        {
          id: borrowedCopy.id,
          status: 'BORROWED',
          activeLoan: {
            memberId: member.id,
            memberName: 'Peminjam Aktif',
            dueDate: '2026-12-22',
          },
        },
      ],
    });

    // PATCH eksemplar BORROWED → 409 COPY_IS_BORROWED
    const patchBorrowed = await request(app)
      .patch(`/api/copies/${borrowedCopy.id}`)
      .set(authHeader(staff.accessToken))
      .send({ status: 'DAMAGED' });
    expect(patchBorrowed.status).toBe(409);
    expect(patchBorrowed.body).toMatchObject({
      success: false,
      error: { code: 'COPY_IS_BORROWED' },
    });

    // PATCH eksemplar AVAILABLE ke DAMAGED sukses
    const patchClean = await request(app)
      .patch(`/api/copies/${cleanCopy.id}`)
      .set(authHeader(staff.accessToken))
      .send({ status: 'DAMAGED', conditionNotes: 'Sampul sobek' });
    expect(patchClean.status).toBe(200);
    expect(patchClean.body).toMatchObject({
      success: true,
      data: { status: 'DAMAGED', conditionNotes: 'Sampul sobek' },
    });

    // DELETE eksemplar dengan riwayat pinjam → 409 COPY_HAS_LOAN_HISTORY
    const delHistory = await request(app)
      .delete(`/api/copies/${returnedCopy.id}`)
      .set(authHeader(staff.accessToken));
    expect(delHistory.status).toBe(409);
    expect(delHistory.body).toMatchObject({
      success: false,
      error: { code: 'COPY_HAS_LOAN_HISTORY' },
    });

    // DELETE eksemplar bersih → 200
    const delClean = await request(app)
      .delete(`/api/copies/${cleanCopy.id}`)
      .set(authHeader(staff.accessToken));
    expect(delClean.status).toBe(200);
  });

  it('returns print labels in exact requested order and reports missing copyIds with 404', async () => {
    const staff = await loginAs('STAFF');
    const rack = await prisma.rack.create({
      data: { code: 'B-02', name: 'Rak Teknologi' },
    });
    const { copies } = await createBookWithCopies(3, {
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      rackId: rack.id,
    });
    const c0 = copies[0];
    const c1 = copies[1];
    const c2 = copies[2];
    if (!c0 || !c1 || !c2) throw new Error('Copies tidak lengkap');

    // Kirim urutan sengaja dibalik: [c2, c0, c1]
    const requestedOrder = [c2.id, c0.id, c1.id];
    const res = await request(app)
      .post('/api/copies/print-labels')
      .set(authHeader(staff.accessToken))
      .send({ copyIds: requestedOrder });

    expect(res.status).toBe(200);
    const payload = (
      res.body as {
        data: {
          libraryName: string;
          labels: Array<{ copyId: string; qrCode: string; rackCode: string | null }>;
        };
      }
    ).data;
    expect(payload.libraryName).toBe('Perpustakaan Digital');
    expect(payload.labels.map((l) => l.copyId)).toEqual(requestedOrder);
    expect(payload.labels[0]?.rackCode).toBe('B-02');

    // ID tidak ada → 404 dengan rincian missing copyId
    const missingId = '99999999-9999-4999-8999-999999999999';
    const missingRes = await request(app)
      .post('/api/copies/print-labels')
      .set(authHeader(staff.accessToken))
      .send({ copyIds: [c0.id, missingId] });
    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toMatchObject({
      success: false,
      error: {
        code: 'NOT_FOUND',
        details: [{ copyId: missingId }],
      },
    });
  });
});
