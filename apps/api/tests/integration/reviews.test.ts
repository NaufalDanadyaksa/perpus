import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies, createLoan } from '../helpers/factories.js';

describe('Reviews & Moderation integration (/api/books/:bookId/reviews, /api/reviews)', () => {
  const app = createApp();

  it('rejects review from member without loan history (403) and validates rating & comment length (400)', async () => {
    const member = await loginAs('MEMBER');
    const { book } = await createBookWithCopies(1, { title: 'Buku Tanpa Pinjam' });

    const notEligible = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(member.accessToken))
      .send({ rating: 5, comment: 'Belum pernah pinjam' });
    expect(notEligible.status).toBe(403);
    expect(notEligible.body).toMatchObject({ error: { code: 'REVIEW_NOT_ELIGIBLE' } });

    const badRating0 = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(member.accessToken))
      .send({ rating: 0 });
    expect(badRating0.status).toBe(400);

    const badRating6 = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(member.accessToken))
      .send({ rating: 6 });
    expect(badRating6.status).toBe(400);

    const tooLongComment = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(member.accessToken))
      .send({ rating: 4, comment: 'a'.repeat(1001) });
    expect(tooLongComment.status).toBe(400);
  });

  it('upserts review, accurately recalculates averageRating & reviewCount across create, update, hide, and delete', async () => {
    const staff = await loginAs('STAFF');
    const m1 = await loginAs('MEMBER');
    const m2 = await loginAs('MEMBER');

    const { book, copies } = await createBookWithCopies(2, { title: 'Atomic Habits' });
    const c1 = copies[0];
    const c2 = copies[1];
    if (!c1 || !c2) throw new Error('Copies tidak tersedia');

    await createLoan({
      memberId: m1.user.id,
      bookCopyId: c1.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    await createLoan({
      memberId: m2.user.id,
      bookCopyId: c2.id,
      status: 'RETURNED',
      dueDate: '2026-12-11',
    });

    // Review 1 (rating 5) → 201
    const r1 = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(m1.accessToken))
      .send({ rating: 5, comment: 'Sangat inspiratif' });
    expect(r1.status).toBe(201);
    const review1Id = (r1.body as { data: { id: string } }).data.id;

    // Review 2 (rating 4) → 201 → rata-rata = 4.50, reviewCount = 2
    const r2 = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(m2.accessToken))
      .send({ rating: 4, comment: 'Bagus sekali' });
    expect(r2.status).toBe(201);
    const review2Id = (r2.body as { data: { id: string } }).data.id;

    let bookRow = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(Number(bookRow.averageRating)).toBe(4.5);
    expect(bookRow.reviewCount).toBe(2);

    // Upsert ulang oleh m2 (rating 3) → 200, tetap 2 baris total, rata-rata = 4.00
    const r2Update = await request(app)
      .post(`/api/books/${book.id}/reviews`)
      .set(authHeader(m2.accessToken))
      .send({ rating: 3, comment: 'Revisi ulasan' });
    expect(r2Update.status).toBe(200);
    expect(await prisma.review.count({ where: { bookId: book.id } })).toBe(2);

    bookRow = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(Number(bookRow.averageRating)).toBe(4);
    expect(bookRow.reviewCount).toBe(2);

    // Moderasi sembunyikan review2 → rata-rata kembali 5.00, reviewCount = 1
    const modRes = await request(app)
      .patch(`/api/reviews/${review2Id}/moderation`)
      .set(authHeader(staff.accessToken))
      .send({ isHidden: true, reason: 'Mengandung spam' });
    expect(modRes.status).toBe(200);

    bookRow = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(Number(bookRow.averageRating)).toBe(5);
    expect(bookRow.reviewCount).toBe(1);

    // Publik dengan includeHidden=true tetap hanya melihat 1 ulasan non-hidden; STAFF melihat 2
    const publicList = await request(app).get(`/api/books/${book.id}/reviews?includeHidden=true`);
    expect((publicList.body as { data: unknown[] }).data).toHaveLength(1);

    const staffList = await request(app)
      .get(`/api/books/${book.id}/reviews?includeHidden=true`)
      .set(authHeader(staff.accessToken));
    expect((staffList.body as { data: unknown[] }).data).toHaveLength(2);

    // Halaman moderasi lintas buku GET /api/reviews menyertakan bookTitle
    const adminModList = await request(app)
      .get('/api/reviews?isHidden=true&search=Atomic')
      .set(authHeader(staff.accessToken));
    expect(adminModList.status).toBe(200);
    expect(adminModList.body).toMatchObject({
      success: true,
      data: [{ id: review2Id, bookTitle: 'Atomic Habits', isHidden: true }],
    });

    // Member m2 tidak boleh menghapus review milik m1 → 404
    const forbiddenDel = await request(app)
      .delete(`/api/reviews/${review1Id}`)
      .set(authHeader(m2.accessToken));
    expect(forbiddenDel.status).toBe(404);

    // STAFF menghapus review1 → averageRating kembali 0, reviewCount 0 + audit REVIEW_DELETE
    const staffDel = await request(app)
      .delete(`/api/reviews/${review1Id}`)
      .set(authHeader(staff.accessToken));
    expect(staffDel.status).toBe(200);

    bookRow = await prisma.book.findUniqueOrThrow({ where: { id: book.id } });
    expect(Number(bookRow.averageRating)).toBe(0);
    expect(bookRow.reviewCount).toBe(0);

    const auditCount = await prisma.auditLog.count({
      where: { actorId: staff.user.id, action: 'REVIEW_DELETE', entityId: review1Id },
    });
    expect(auditCount).toBe(1);
  });
});
