import { describe, expect, it } from 'vitest';
import { loginSchema } from '../schemas/auth.js';
import { bookCatalogQuerySchema } from '../schemas/book.js';
import { borrowSchema } from '../schemas/loan.js';
import { updateOperatingHoursSchema } from '../schemas/operating.js';
import { updateUserStatusSchema } from '../schemas/user.js';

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
});
