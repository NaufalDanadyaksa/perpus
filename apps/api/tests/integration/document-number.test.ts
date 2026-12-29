import { describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { nextDocumentNumbers } from '../../src/lib/document-number.js';

describe('nextDocumentNumbers concurrency & sequencing', () => {
  it('generates 20 unique sequential loan numbers under parallel calls', async () => {
    const date = '2026-12-15';
    const parallelCount = 20;

    const results = await Promise.all(
      Array.from({ length: parallelCount }, () =>
        prisma.$transaction((tx) => nextDocumentNumbers(tx, 'LN', date, 1), {
          maxWait: 10_000,
          timeout: 10_000,
        }),
      ),
    );

    const codes = results.flat();
    expect(codes).toHaveLength(parallelCount);
    expect(new Set(codes).size).toBe(parallelCount);

    const sorted = [...codes].sort();
    expect(sorted[0]).toBe('LN-20261215-0001');
    expect(sorted[parallelCount - 1]).toBe('LN-20261215-0020');
  });

  it('allocates contiguous batch numbers atomically for receipt prefix', async () => {
    const batch1 = await prisma.$transaction((tx) =>
      nextDocumentNumbers(tx, 'RC', '2026-12-15', 3),
    );
    const batch2 = await prisma.$transaction((tx) =>
      nextDocumentNumbers(tx, 'RC', '2026-12-15', 2),
    );

    expect(batch1).toEqual(['RC-20261215-0001', 'RC-20261215-0002', 'RC-20261215-0003']);
    expect(batch2).toEqual(['RC-20261215-0004', 'RC-20261215-0005']);
  });
});
