import { describe, expect, it, vi } from 'vitest';
import { QR_CODE_REGEX } from '@perpus/shared';
import { AppError } from '../../../lib/app-error.js';
import { QR_LOCK_KEY, generateUniqueQrCodes, type QrCodeTxLike } from '../qr-code.service.js';
import { randomQrCandidate } from '../../../utils/qr-generator.js';

function createMockTx(takenUsers: ReadonlySet<string>, takenCopies: ReadonlySet<string>) {
  const executeRaw = vi.fn<QrCodeTxLike['$executeRaw']>(() => Promise.resolve(0));
  const findUsers = vi.fn(
    (args: {
      where: { memberQrCode: { in: string[] } };
      select: { memberQrCode: true };
    }): Promise<Array<{ memberQrCode: string | null }>> =>
      Promise.resolve(
        args.where.memberQrCode.in
          .filter((code) => takenUsers.has(code))
          .map((code) => ({ memberQrCode: code })),
      ),
  );
  const findCopies = vi.fn(
    (args: {
      where: { qrCode: { in: string[] } };
      select: { qrCode: true };
    }): Promise<Array<{ qrCode: string }>> =>
      Promise.resolve(
        args.where.qrCode.in
          .filter((code) => takenCopies.has(code))
          .map((code) => ({ qrCode: code })),
      ),
  );

  const tx: QrCodeTxLike = {
    $executeRaw: executeRaw,
    user: { findMany: findUsers },
    bookCopy: { findMany: findCopies },
  };

  return { tx, executeRaw, findUsers, findCopies };
}

describe('randomQrCandidate', () => {
  it('menghasilkan kandidat 5 karakter sesuai QR_CODE_REGEX', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = randomQrCandidate();
      expect(code).toMatch(QR_CODE_REGEX);
    }
  });
});

describe('generateUniqueQrCodes', () => {
  it('mengembalikan array kosong tanpa query saat count === 0', async () => {
    const { tx, executeRaw, findUsers, findCopies } = createMockTx(new Set(), new Set());

    const result = await generateUniqueQrCodes(tx, 0);

    expect(result).toEqual([]);
    expect(executeRaw).not.toHaveBeenCalled();
    expect(findUsers).not.toHaveBeenCalled();
    expect(findCopies).not.toHaveBeenCalled();
  });

  it('menolak count negatif atau bukan bilangan bulat', async () => {
    const { tx } = createMockTx(new Set(), new Set());

    await expect(generateUniqueQrCodes(tx, -1)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(generateUniqueQrCodes(tx, 1.5)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it('mengambil advisory lock, melewati kode yang sudah dipakai di users/book_copies, dan menjaga case-sensitivity', async () => {
    const takenUsers = new Set(['aB12c', 'XyZ09']);
    const takenCopies = new Set(['kL98m']);
    const { tx, executeRaw, findUsers, findCopies } = createMockTx(takenUsers, takenCopies);

    const sequence = [
      'aB12c', // tabrak user
      'kL98m', // tabrak copy
      'Ab12c', // beda kapitalisasi -> bebas!
      'XyZ09', // tabrak user
      'pQ77r', // bebas
      'pQ77r', // duplikat lokal -> harus disaring Set
      'M3n4P', // bebas
    ];
    let cursor = 0;
    const generateCandidate = (): string => {
      const value = sequence[cursor % sequence.length];
      cursor += 1;
      return value ?? 'Zz999';
    };

    const codes = await generateUniqueQrCodes(tx, 3, { generateCandidate });

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(executeRaw.mock.calls[0]?.[1]).toBe(QR_LOCK_KEY);
    expect(findUsers).toHaveBeenCalledTimes(1);
    expect(findCopies).toHaveBeenCalledTimes(1);

    expect(codes).toHaveLength(3);
    expect(new Set(codes).size).toBe(3);
    expect(codes).toEqual(['Ab12c', 'pQ77r', 'M3n4P']);
    for (const code of codes) {
      expect(takenUsers.has(code)).toBe(false);
      expect(takenCopies.has(code)).toBe(false);
      expect(code).toMatch(QR_CODE_REGEX);
    }
  });

  it('melakukan retry lintas ronde bila ronde pertama belum mencukupi', async () => {
    const takenUsers = new Set(['AA001', 'AA002', 'AA003', 'AA004']);
    const { tx, findUsers, findCopies } = createMockTx(takenUsers, new Set());

    const sequence = ['AA001', 'AA002', 'AA003', 'AA004', 'BB001', 'BB002', 'BB003', 'BB004'];
    let index = 0;
    const generateCandidate = (): string => {
      const next = sequence[index];
      index += 1;
      return next ?? 'CC001';
    };

    const codes = await generateUniqueQrCodes(tx, 2, { generateCandidate });

    expect(codes).toEqual(['BB001', 'BB002']);
    expect(findUsers.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(findCopies.mock.calls.length).toBe(findUsers.mock.calls.length);
  });

  it('melempar AppError QR_GENERATION_FAILED jika retry habis', async () => {
    const takenCopies = new Set(['FULL1']);
    const { tx } = createMockTx(new Set(), takenCopies);

    const promise = generateUniqueQrCodes(tx, 1, {
      generateCandidate: () => 'FULL1',
      maxRounds: 3,
    });

    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({
      code: 'QR_GENERATION_FAILED',
      status: 500,
    });
  });
});
