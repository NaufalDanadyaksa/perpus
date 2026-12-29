import { QR_MAX_RETRY } from '@perpus/shared';
import { AppError } from '../../lib/app-error.js';
import type { Tx } from '../../lib/db-types.js';
import { randomQrCandidate } from '../../utils/qr-generator.js';

/**
 * Kunci advisory lock transaksi PostgreSQL untuk menserialisasi pembuatan
 * kode QR lintas tabel (`users.memberQrCode` dan `book_copies.qrCode`).
 */
export const QR_LOCK_KEY = 50_001n;

export interface QrCodeTxLike {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): PromiseLike<number>;
  user: {
    findMany(args: {
      where: { memberQrCode: { in: string[] } };
      select: { memberQrCode: true };
    }): PromiseLike<Array<{ memberQrCode: string | null }>>;
  };
  bookCopy: {
    findMany(args: {
      where: { qrCode: { in: string[] } };
      select: { qrCode: true };
    }): PromiseLike<Array<{ qrCode: string }>>;
  };
}

export interface GenerateQrOptions {
  generateCandidate?: () => string;
  maxRounds?: number;
}

/**
 * Menghasilkan `count` kode QR 5 karakter case-sensitive yang unik secara global
 * di tabel `users.memberQrCode` maupun `book_copies.qrCode`.
 *
 * Wajib dipanggil di dalam `prisma.$transaction` agar advisory lock berlaku
 * hingga transaksi selesai (commit/rollback).
 */
export async function generateUniqueQrCodes(
  tx: Tx | QrCodeTxLike,
  count: number,
  options: GenerateQrOptions = {},
): Promise<string[]> {
  if (!Number.isInteger(count) || count < 0) {
    throw new AppError('BAD_REQUEST', 'Jumlah kode QR harus berupa bilangan bulat non-negatif');
  }

  if (count === 0) {
    return [];
  }

  const generateCandidate = options.generateCandidate ?? randomQrCandidate;
  const maxRounds = options.maxRounds ?? QR_MAX_RETRY;

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QR_LOCK_KEY})`;

  const result = new Set<string>();

  for (let round = 0; round < maxRounds && result.size < count; round += 1) {
    const needed = count - result.size;
    const batchTarget = Math.max(needed * 2, needed + 2);
    const candidates = new Set<string>();
    const maxDrawAttempts = batchTarget * 5;

    for (let draw = 0; draw < maxDrawAttempts && candidates.size < batchTarget; draw += 1) {
      const candidate = generateCandidate();
      if (!result.has(candidate)) {
        candidates.add(candidate);
      }
    }

    if (candidates.size === 0) {
      break;
    }

    const candidateList = Array.from(candidates);
    const [existingUsers, existingCopies] = await Promise.all([
      tx.user.findMany({
        where: { memberQrCode: { in: candidateList } },
        select: { memberQrCode: true },
      }),
      tx.bookCopy.findMany({
        where: { qrCode: { in: candidateList } },
        select: { qrCode: true },
      }),
    ]);

    const taken = new Set<string>();
    for (const row of existingUsers) {
      if (row.memberQrCode !== null) {
        taken.add(row.memberQrCode);
      }
    }
    for (const row of existingCopies) {
      taken.add(row.qrCode);
    }

    for (const candidate of candidateList) {
      if (!taken.has(candidate)) {
        result.add(candidate);
        if (result.size === count) {
          break;
        }
      }
    }
  }

  if (result.size < count) {
    throw new AppError('QR_GENERATION_FAILED');
  }

  return Array.from(result);
}
