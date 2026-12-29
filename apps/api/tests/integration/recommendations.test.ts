import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies, createLoan } from '../helpers/factories.js';

describe('Hybrid Recommendations integration (GET /api/recommendations)', () => {
  const app = createApp();

  it('personalizes recommendations by borrowing history, excludes borrowed books, and falls back for guests/new members', async () => {
    const [catTech, catFiksi] = await Promise.all([
      prisma.category.create({ data: { name: 'Teknologi', slug: 'teknologi' } }),
      prisma.category.create({ data: { name: 'Fiksi', slug: 'fiksi' } }),
    ]);

    const { book: borrowedTech, copies: cBorrowed } = await createBookWithCopies(2, {
      title: 'Clean Code',
      author: 'Robert C. Martin',
      categoryIds: [catTech.id],
    });
    const { book: candTech } = await createBookWithCopies(2, {
      title: 'Clean Architecture',
      author: 'Robert C. Martin',
      categoryIds: [catTech.id],
    });
    const { book: candFiksi } = await createBookWithCopies(2, {
      title: 'Laskar Pelangi',
      author: 'Andrea Hirata',
      categoryIds: [catFiksi.id],
    });

    const techMember = await loginAs('MEMBER');
    const newMember = await loginAs('MEMBER');
    const copy0 = cBorrowed[0];
    if (!copy0) throw new Error('Copy tidak tersedia');

    await createLoan({
      memberId: techMember.user.id,
      bookCopyId: copy0.id,
      status: 'RETURNED',
      dueDate: '2026-12-10',
    });

    // Member dengan riwayat Teknologi: tidak memuat buku yang pernah dipinjam, merekomendasikan Teknologi
    const personalRes = await request(app)
      .get('/api/recommendations?limit=10')
      .set(authHeader(techMember.accessToken));

    expect(personalRes.status).toBe(200);
    const personalItems = (
      personalRes.body as {
        data: Array<{ book: { id: string }; score: number; reason: string }>;
      }
    ).data;
    const personalIds = personalItems.map((item) => item.book.id);

    expect(personalIds).not.toContain(borrowedTech.id);
    expect(new Set(personalIds).size).toBe(personalIds.length);
    expect(personalIds[0]).toBe(candTech.id);
    expect(personalItems[0]?.reason).toContain('Teknologi');
    expect(personalIds).toContain(candFiksi.id);

    // Guest → fallback cold-start dengan reason standar
    const guestRes = await request(app).get('/api/recommendations?limit=5');
    expect(guestRes.status).toBe(200);
    const guestItems = (guestRes.body as { data: Array<{ reason: string }> }).data;
    expect(guestItems.length).toBeGreaterThanOrEqual(1);
    expect(guestItems.every((item) => item.reason === 'Buku terpopuler & rating tertinggi')).toBe(
      true,
    );

    // Member baru tanpa riwayat → fallback cold-start
    const newMemberRes = await request(app)
      .get('/api/recommendations?limit=5')
      .set(authHeader(newMember.accessToken));
    expect(newMemberRes.status).toBe(200);
    const newItems = (newMemberRes.body as { data: Array<{ reason: string }> }).data;
    expect(newItems.length).toBeGreaterThanOrEqual(1);
    expect(newItems.every((item) => item.reason === 'Buku terpopuler & rating tertinggi')).toBe(
      true,
    );
  });
});
