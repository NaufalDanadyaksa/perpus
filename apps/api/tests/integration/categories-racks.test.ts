import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { createBookWithCopies } from '../helpers/factories.js';

describe('Categories & Racks integration (/api/categories, /api/racks)', () => {
  const app = createApp();

  it('allows guests to list categories and racks with bookCount, and forbids MEMBER from mutating (403)', async () => {
    const member = await loginAs('MEMBER');

    const guestCat = await request(app).get('/api/categories?all=true');
    expect(guestCat.status).toBe(200);
    expect(Array.isArray((guestCat.body as { data: unknown }).data)).toBe(true);
    expect((guestCat.body as { meta?: unknown }).meta).toBeUndefined();

    const guestRack = await request(app).get('/api/racks?all=true');
    expect(guestRack.status).toBe(200);
    expect(Array.isArray((guestRack.body as { data: unknown }).data)).toBe(true);
    expect((guestRack.body as { meta?: unknown }).meta).toBeUndefined();

    const memberPostCat = await request(app)
      .post('/api/categories')
      .set(authHeader(member.accessToken))
      .send({ name: 'Fiksi' });
    expect(memberPostCat.status).toBe(403);

    const memberPostRack = await request(app)
      .post('/api/racks')
      .set(authHeader(member.accessToken))
      .send({ code: 'A-01', name: 'Rak Fiksi', location: 'Lantai 1' });
    expect(memberPostRack.status).toBe(403);
  });

  it('handles category CRUD, slug collision suffix (-2), duplicate name (409), and preserves books on delete', async () => {
    const staff = await loginAs('STAFF');

    const c1 = await request(app)
      .post('/api/categories')
      .set(authHeader(staff.accessToken))
      .send({ name: 'Teknologi Informasi', description: 'Buku IT' });
    expect(c1.status).toBe(201);
    const cat1 = (c1.body as { data: { id: string; slug: string } }).data;
    expect(cat1.slug).toBe('teknologi-informasi');

    // Nama duplikat → 409 CATEGORY_EXISTS
    const dup = await request(app)
      .post('/api/categories')
      .set(authHeader(staff.accessToken))
      .send({ name: 'Teknologi Informasi' });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({
      success: false,
      error: { code: 'CATEGORY_EXISTS' },
    });

    // Nama berbeda tetapi slug sama + description null (opsional kosong) → 201 & otomatis suffix -2
    const c2 = await request(app)
      .post('/api/categories')
      .set(authHeader(staff.accessToken))
      .send({ name: 'Teknologi! Informasi', description: null });
    expect(c2.status).toBe(201);
    expect((c2.body as { data: { slug: string; description: string | null } }).data).toMatchObject({
      slug: 'teknologi-informasi-2',
      description: null,
    });

    // Hubungkan buku ke cat1, cek bookCount, lalu hapus cat1 → buku tetap ada
    const { book } = await createBookWithCopies(1, { categoryIds: [cat1.id] });

    const listRes = await request(app).get('/api/categories');
    const items = (listRes.body as { data: Array<{ id: string; bookCount: number }> }).data;
    const found = items.find((item) => item.id === cat1.id);
    expect(found?.bookCount).toBe(1);

    const delRes = await request(app)
      .delete(`/api/categories/${cat1.id}`)
      .set(authHeader(staff.accessToken));
    expect(delRes.status).toBe(200);

    const bookStillExists = await prisma.book.findUnique({ where: { id: book.id } });
    expect(bookStillExists).not.toBeNull();
  });

  it('handles rack CRUD, requires non-empty location, enforces duplicate code (409), and sets books.rackId to null on delete', async () => {
    const staff = await loginAs('STAFF');

    // Lokasi fisik kosong/tidak dikirim → 400 VALIDATION_ERROR dengan pesan ramah pengguna
    const missingLocation = await request(app)
      .post('/api/racks')
      .set(authHeader(staff.accessToken))
      .send({ code: 'A-00', name: 'Rak Tanpa Lokasi', location: '   ' });
    expect(missingLocation.status).toBe(400);
    expect(missingLocation.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        details: [{ path: 'location', message: 'Lokasi fisik rak wajib diisi' }],
      },
    });

    const r1 = await request(app)
      .post('/api/racks')
      .set(authHeader(staff.accessToken))
      .send({ code: 'A-01', name: 'Rak Fiksi', location: 'Lantai 1' });
    expect(r1.status).toBe(201);
    const rackId = (r1.body as { data: { id: string } }).data.id;

    const dup = await request(app)
      .post('/api/racks')
      .set(authHeader(staff.accessToken))
      .send({ code: 'A-01', name: 'Rak Duplikat', location: 'Lantai 2' });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({
      success: false,
      error: { code: 'RACK_CODE_EXISTS' },
    });

    const { book } = await createBookWithCopies(1, { rackId });

    const patchRes = await request(app)
      .patch(`/api/racks/${rackId}`)
      .set(authHeader(staff.accessToken))
      .send({ name: 'Rak Fiksi Utama' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body).toMatchObject({
      success: true,
      data: { name: 'Rak Fiksi Utama', bookCount: 1 },
    });

    const delRes = await request(app)
      .delete(`/api/racks/${rackId}`)
      .set(authHeader(staff.accessToken));
    expect(delRes.status).toBe(200);

    const bookAfter = await prisma.book.findUnique({
      where: { id: book.id },
      select: { rackId: true },
    });
    expect(bookAfter?.rackId).toBeNull();
  });
});
