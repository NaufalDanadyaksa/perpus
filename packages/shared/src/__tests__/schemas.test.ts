import { describe, expect, it } from 'vitest';
import { humanizeValidationMessage } from '../errors/validation-messages.js';
import { loginSchema, registerSchema } from '../schemas/auth.js';
import { bookCatalogQuerySchema, createBookSchema } from '../schemas/book.js';
import { createCategorySchema, listCategoriesQuerySchema } from '../schemas/category.js';
import { borrowSchema } from '../schemas/loan.js';
import { createHolidaySchema, updateOperatingHoursSchema } from '../schemas/operating.js';
import { createRackSchema, listRacksQuerySchema, updateRackSchema } from '../schemas/rack.js';
import { createUserSchema, updateUserStatusSchema } from '../schemas/user.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('Zod validation schemas', () => {
  it('rejects unknown fields via strict()', () => {
    const result = loginSchema.safeParse({
      email: 'member@perpus.local',
      password: 'password123',
      extraField: 'not-allowed',
    });
    expect(result.success).toBe(false);
  });

  it('rejects duplicate copy IDs in borrowSchema', () => {
    const result = borrowSchema.safeParse({
      memberId: UUID_1,
      bookCopyIds: [UUID_2, UUID_2],
    });
    expect(result.success).toBe(false);

    const ok = borrowSchema.safeParse({
      memberId: UUID_1,
      bookCopyIds: [UUID_2, UUID_3],
    });
    expect(ok.success).toBe(true);
  });

  it('rejects operating hours when all days are closed', () => {
    const hours = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isOpen: false,
      openTime: '08:00',
      closeTime: '17:00',
    }));
    const result = updateOperatingHoursSchema.safeParse({ hours });
    expect(result.success).toBe(false);
  });

  it('requires suspension reason when status is SUSPENDED', () => {
    expect(updateUserStatusSchema.safeParse({ status: 'SUSPENDED' }).success).toBe(false);
    expect(updateUserStatusSchema.safeParse({ status: 'SUSPENDED', reason: 'abc' }).success).toBe(
      false,
    );
    expect(
      updateUserStatusSchema.safeParse({
        status: 'SUSPENDED',
        reason: 'Melanggar tata tertib perpustakaan',
      }).success,
    ).toBe(true);
  });

  it('parses CSV categoryIds in bookCatalogQuerySchema', () => {
    const parsed = bookCatalogQuerySchema.parse({
      categoryIds: `${UUID_1},${UUID_2}`,
      availability: 'available',
      sort: 'rating',
    });
    expect(parsed.categoryIds).toEqual([UUID_1, UUID_2]);
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
  });

  it('accepts all=true query param on listCategoriesQuerySchema and listRacksQuerySchema', () => {
    const catQuery = listCategoriesQuerySchema.safeParse({ all: 'true' });
    expect(catQuery.success).toBe(true);
    if (catQuery.success) {
      expect(catQuery.data.all).toBe(true);
    }

    const rackQuery = listRacksQuerySchema.safeParse({ all: true });
    expect(rackQuery.success).toBe(true);
    if (rackQuery.success) {
      expect(rackQuery.data.all).toBe(true);
    }
  });

  it('accepts null and undefined for optional fields on create schemas', () => {
    expect(createCategorySchema.safeParse({ name: 'Fiksi', description: null }).success).toBe(true);
    expect(createCategorySchema.safeParse({ name: 'Fiksi' }).success).toBe(true);

    expect(
      registerSchema.safeParse({
        name: 'Nadia Kusuma',
        email: 'nadia@example.com',
        password: 'Password123',
        phone: null,
        address: null,
      }).success,
    ).toBe(true);

    expect(
      createUserSchema.safeParse({
        name: 'Budi Santoso',
        email: 'budi@example.com',
        password: 'Password123',
        role: 'MEMBER',
        phone: null,
        address: null,
      }).success,
    ).toBe(true);

    expect(
      createHolidaySchema.safeParse({
        date: '2026-08-17',
        name: 'Hari Kemerdekaan',
        description: null,
      }).success,
    ).toBe(true);
  });

  it('requires non-empty location on createRackSchema and rejects empty/null location on updateRackSchema', () => {
    const missingLoc = createRackSchema.safeParse({ code: 'A-01', name: 'Rak Fiksi' });
    expect(missingLoc.success).toBe(false);
    if (!missingLoc.success) {
      expect(missingLoc.error.issues[0]?.message).toBe('Lokasi fisik rak wajib diisi');
    }

    const blankLoc = createRackSchema.safeParse({
      code: 'A-01',
      name: 'Rak Fiksi',
      location: '   ',
    });
    expect(blankLoc.success).toBe(false);
    if (!blankLoc.success) {
      expect(blankLoc.error.issues[0]?.message).toBe('Lokasi fisik rak wajib diisi');
    }

    const validRack = createRackSchema.safeParse({
      code: 'A-01',
      name: 'Rak Fiksi',
      location: 'Lantai 1 · Sayap Utara',
    });
    expect(validRack.success).toBe(true);

    const nullUpdateLoc = updateRackSchema.safeParse({ location: null });
    expect(nullUpdateLoc.success).toBe(false);

    const emptyUpdateLoc = updateRackSchema.safeParse({ location: '' });
    expect(emptyUpdateLoc.success).toBe(false);
    if (!emptyUpdateLoc.success) {
      expect(emptyUpdateLoc.error.issues[0]?.message).toBe('Lokasi fisik rak wajib diisi');
    }

    expect(updateRackSchema.safeParse({ name: 'Rak Fiksi Baru' }).success).toBe(true);
  });

  it('produces friendly non-technical Indonesian validation messages for type, NaN, and strict key errors', () => {
    const technicalJargonRegex =
      /\b(invalid input|expected|received|string|null|undefined|nan|uuid|unrecognized key)\b/i;

    const nullName = createCategorySchema.safeParse({ name: null });
    expect(nullName.success).toBe(false);
    if (!nullName.success) {
      const msg = nullName.error.issues[0]?.message ?? '';
      expect(msg).toBe('Bagian ini wajib diisi');
      expect(msg).not.toMatch(technicalJargonRegex);
    }

    const nanPages = createBookSchema.safeParse({
      title: 'Laut Bercerita',
      author: 'Leila S. Chudori',
      pages: Number.NaN,
    });
    expect(nanPages.success).toBe(false);
    if (!nanPages.success) {
      const msg = nanPages.error.issues[0]?.message ?? '';
      expect(msg).toBe('Mohon masukkan angka yang benar');
      expect(msg).not.toMatch(technicalJargonRegex);
    }

    const extraKey = loginSchema.safeParse({
      email: 'member@perpus.local',
      password: 'password123',
      extraField: 'unexpected',
    });
    expect(extraKey.success).toBe(false);
    if (!extraKey.success) {
      const msg = extraKey.error.issues[0]?.message ?? '';
      expect(msg).toBe('Terdapat data tambahan yang tidak dikenali sistem');
      expect(msg).not.toMatch(technicalJargonRegex);
    }

    expect(humanizeValidationMessage('Invalid input: expected string, received null')).toBe(
      'Bagian ini wajib diisi',
    );
    expect(humanizeValidationMessage('Invalid input: expected number, received NaN')).toBe(
      'Mohon masukkan angka yang benar',
    );
    expect(humanizeValidationMessage('Format UUID tidak valid')).toBe('Pilihan data tidak valid');
    expect(humanizeValidationMessage('Nama kategori minimal 2 karakter')).toBe(
      'Nama kategori minimal 2 karakter',
    );
  });
});
