import { describe, expect, it } from 'vitest';
import { buildDocumentNumber, formatDateId, formatRupiah } from '../utils/format.js';
import { buildPaginationMeta, toSkipTake } from '../utils/pagination.js';
import { slugify } from '../utils/slug.js';

describe('format, pagination, and slug utilities', () => {
  it('formats Rupiah with regular space separator', () => {
    expect(formatRupiah(10_000)).toBe('Rp 10.000');
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(-2500)).toBe('-Rp 2.500');
  });

  it('formats dates in Indonesian short-month format', () => {
    expect(formatDateId('2026-12-14')).toBe('14 Des 2026');
    expect(formatDateId('2026-05-01')).toBe('1 Mei 2026');
  });

  it('builds 4-digit padded document numbers', () => {
    expect(buildDocumentNumber('LN', '2026-12-14', 1)).toBe('LN-20261214-0001');
    expect(buildDocumentNumber('RC', '2026-12-14', 42)).toBe('RC-20261214-0042');
  });

  it('builds pagination meta and skip/take', () => {
    expect(buildPaginationMeta(1, 20, 0)).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
    });
    expect(buildPaginationMeta(2, 20, 45)).toEqual({
      page: 2,
      limit: 20,
      total: 45,
      totalPages: 3,
    });
    expect(toSkipTake(3, 20)).toEqual({ skip: 40, take: 20 });
  });

  it('slugifies text safely', () => {
    expect(slugify('Fiksi & Sastra Indonesia!')).toBe('fiksi-sastra-indonesia');
    expect(slugify('Café Pemrograman')).toBe('cafe-pemrograman');
  });
});
