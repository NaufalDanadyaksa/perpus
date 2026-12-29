import fs from 'node:fs';
import path from 'node:path';
import { QR_CODE_REGEX } from '@perpus/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, resolveUploadDir } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies, createLoan, createMember } from '../helpers/factories.js';

// PNG 1x1 pixel valid (67 byte)
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Books catalog, detail, CRUD & cover upload integration (/api/books)', () => {
  const app = createApp();

  it('supports catalog search (case-insensitive), multi-category filter, availability, popular sort, and limit validation', async () => {
    const [catFiksi, catSains] = await Promise.all([
      prisma.category.create({ data: { name: 'Fiksi', slug: 'fiksi' } }),
      prisma.category.create({ data: { name: 'Sains', slug: 'sains' } }),
    ]);

    const { book: laskar, copies: laskarCopies } = await createBookWithCopies(2, {
      title: 'Laskar Pelangi',
      author: 'Andrea Hirata',
      publishYear: 2005,
      categoryIds: [catFiksi.id],
    });
    const { book: kosmos, copies: kosmosCopies } = await createBookWithCopies(2, {
      title: 'Kosmos',
      author: 'Carl Sagan',
      publishYear: 1980,
      categoryIds: [catSains.id],
    });
    const { book: habis } = await createBookWithCopies(1, {
      title: 'Buku Habis',
      author: 'Penulis C',
      categoryIds: [catFiksi.id],
      copyStatus: 'DAMAGED',
    });

    // Buat 2 riwayat pinjaman untuk Kosmos dan 1 untuk Laskar agar sort=popular menempatkan Kosmos #1
    const { user: m1 } = await createMember();
    const { user: m2 } = await createMember();
    const kCopy0 = kosmosCopies[0];
    const kCopy1 = kosmosCopies[1];
    const lCopy0 = laskarCopies[0];
    if (!kCopy0 || !kCopy1 || !lCopy0) throw new Error('Copies tidak tersedia');

    await createLoan({
      memberId: m1.id,
      bookCopyId: kCopy0.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });
    await createLoan({
      memberId: m2.id,
      bookCopyId: kCopy1.id,
      status: 'RETURNED',
      dueDate: '2026-12-11',
    });
    await createLoan({
      memberId: m1.id,
      bookCopyId: lCopy0.id,
      status: 'RETURNED',
      dueDate: '2026-12-12',
    });

    // 1. Search case-insensitive "laskar"
    const searchRes = await request(app).get('/api/books?search=laskar');
    expect(searchRes.status).toBe(200);
    const searchItems = (searchRes.body as { data: Array<{ id: string; title: string }> }).data;
    expect(searchItems).toHaveLength(1);
    expect(searchItems[0]?.id).toBe(laskar.id);

    // 2. Multi-category CSV filter
    const multiCatRes = await request(app).get(
      `/api/books?categoryIds=${catFiksi.id},${catSains.id}`,
    );
    expect(multiCatRes.status).toBe(200);
    expect((multiCatRes.body as { meta: { total: number } }).meta.total).toBe(3);

    // 3. availability=available mengecualikan buku tanpa eksemplar AVAILABLE
    const availRes = await request(app).get('/api/books?availability=available');
    expect(availRes.status).toBe(200);
    const availIds = (availRes.body as { data: Array<{ id: string }> }).data.map((b) => b.id);
    expect(availIds).toContain(laskar.id);
    expect(availIds).toContain(kosmos.id);
    expect(availIds).not.toContain(habis.id);

    // 4. sort=popular menempatkan Kosmos (2 loan) sebelum Laskar (1 loan)
    const popularRes = await request(app).get('/api/books?sort=popular');
    expect(popularRes.status).toBe(200);
    const popularIds = (popularRes.body as { data: Array<{ id: string }> }).data.map((b) => b.id);
    expect(popularIds[0]).toBe(kosmos.id);
    expect(popularIds[1]).toBe(laskar.id);

    // 5. limit=101 ditolak 400 VALIDATION_ERROR
    const badLimit = await request(app).get('/api/books?limit=101');
    expect(badLimit.status).toBe(400);
    expect(badLimit.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('hides copy qrCode from guests, shows qrCode to STAFF, and computes viewer.canReview for MEMBER', async () => {
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');
    const { book, copies } = await createBookWithCopies(2, { title: 'Bumi Manusia' });
    const firstCopy = copies[0];
    if (!firstCopy) throw new Error('Copy tidak tersedia');

    // Guest tidak melihat qrCode eksemplar
    const guestDetail = await request(app).get(`/api/books/${book.id}`);
    expect(guestDetail.status).toBe(200);
    const guestCopies = (guestDetail.body as { data: { copies: Array<Record<string, unknown>> } })
      .data.copies;
    expect(guestCopies).toHaveLength(2);
    expect(guestCopies[0]?.['qrCode']).toBeUndefined();

    // STAFF melihat qrCode eksemplar
    const staffDetail = await request(app)
      .get(`/api/books/${book.id}`)
      .set(authHeader(staff.accessToken));
    expect(staffDetail.status).toBe(200);
    const staffCopies = (staffDetail.body as { data: { copies: Array<{ qrCode?: string }> } }).data
      .copies;
    expect(staffCopies[0]?.qrCode).toMatch(QR_CODE_REGEX);

    // MEMBER sebelum meminjam: canReview = false
    const beforeLoan = await request(app)
      .get(`/api/books/${book.id}`)
      .set(authHeader(member.accessToken));
    expect(beforeLoan.status).toBe(200);
    expect(beforeLoan.body).toMatchObject({
      success: true,
      data: {
        viewer: { canReview: false, myReview: null },
      },
    });

    // MEMBER sesudah meminjam: canReview = true
    await createLoan({
      memberId: member.user.id,
      bookCopyId: firstCopy.id,
      status: 'RETURNED',
      dueDate: '2026-12-12',
    });

    const afterLoan = await request(app)
      .get(`/api/books/${book.id}`)
      .set(authHeader(member.accessToken));
    expect(afterLoan.status).toBe(200);
    expect(afterLoan.body).toMatchObject({
      success: true,
      data: {
        viewer: { canReview: true, myReview: null },
      },
    });
  });

  it('creates a book with initialCopies=5 unique QR codes, enforces unique ISBN (409), and validates cover upload/delete', async () => {
    const staff = await loginAs('STAFF');

    const createRes = await request(app)
      .post('/api/books')
      .set(authHeader(staff.accessToken))
      .send({
        title: 'Clean Architecture',
        author: 'Robert C. Martin',
        isbn: '978-0134494166',
        publishYear: 2017,
        initialCopies: 5,
      });

    expect(createRes.status).toBe(201);
    const created = (
      createRes.body as {
        data: { id: string; copies: Array<{ qrCode: string }>; copiesSummary: { total: number } };
      }
    ).data;
    expect(created.copiesSummary.total).toBe(5);
    expect(created.copies).toHaveLength(5);
    const qrSet = new Set(created.copies.map((c) => c.qrCode));
    expect(qrSet.size).toBe(5);
    for (const qr of qrSet) {
      expect(qr).toMatch(QR_CODE_REGEX);
    }

    // Duplikat ISBN → 409 ISBN_TAKEN
    const dupIsbn = await request(app).post('/api/books').set(authHeader(staff.accessToken)).send({
      title: 'Duplikat ISBN',
      author: 'Penulis Lain',
      isbn: '978-0134494166',
    });
    expect(dupIsbn.status).toBe(409);
    expect(dupIsbn.body).toMatchObject({
      success: false,
      error: { code: 'ISBN_TAKEN' },
    });

    // Upload .gif → 400 INVALID_FILE_TYPE
    const badType = await request(app)
      .put(`/api/books/${created.id}/cover`)
      .set(authHeader(staff.accessToken))
      .attach('cover', Buffer.from('GIF89a'), { filename: 'cover.gif', contentType: 'image/gif' });
    expect(badType.status).toBe(400);
    expect(badType.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_FILE_TYPE' },
    });

    // Upload 3MB → 413 FILE_TOO_LARGE
    const largeBuffer = Buffer.alloc(3 * 1024 * 1024, 1);
    const tooLarge = await request(app)
      .put(`/api/books/${created.id}/cover`)
      .set(authHeader(staff.accessToken))
      .attach('cover', largeBuffer, { filename: 'big.png', contentType: 'image/png' });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body).toMatchObject({
      success: false,
      error: { code: 'FILE_TOO_LARGE' },
    });

    // Upload .png valid → 200 dan file tersimpan di disk
    const okUpload = await request(app)
      .put(`/api/books/${created.id}/cover`)
      .set(authHeader(staff.accessToken))
      .attach('cover', TINY_PNG_BUFFER, { filename: 'cover.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(200);
    const coverUrl = (okUpload.body as { data: { coverUrl: string } }).data.coverUrl;
    expect(coverUrl).toMatch(/^\/uploads\/covers\/[0-9a-f-]+\.png$/);

    const diskPath = path.join(resolveUploadDir(), path.basename(coverUrl));
    expect(fs.existsSync(diskPath)).toBe(true);

    // Hapus cover → null dan file terhapus dari disk
    const delCover = await request(app)
      .delete(`/api/books/${created.id}/cover`)
      .set(authHeader(staff.accessToken));
    expect(delCover.status).toBe(200);
    expect(fs.existsSync(diskPath)).toBe(false);
  });

  it('blocks deleting books with loan history (409) and allows deleting clean books', async () => {
    const staff = await loginAs('STAFF');
    const { user: member } = await createMember();
    const { book: historyBook, copies } = await createBookWithCopies(1);
    const firstCopy = copies[0];
    if (!firstCopy) throw new Error('Copy tidak tersedia');

    await createLoan({
      memberId: member.id,
      bookCopyId: firstCopy.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });

    const blocked = await request(app)
      .delete(`/api/books/${historyBook.id}`)
      .set(authHeader(staff.accessToken));
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({
      success: false,
      error: { code: 'BOOK_HAS_LOAN_HISTORY' },
    });

    const { book: cleanBook } = await createBookWithCopies(2);
    const deleted = await request(app)
      .delete(`/api/books/${cleanBook.id}`)
      .set(authHeader(staff.accessToken));
    expect(deleted.status).toBe(200);
  });
});
