import { buildDocumentNumber, type DateString } from '@perpus/shared';
import type { Db } from './db-types.js';

export type DocumentPrefix = 'LN' | 'RC';

const MAX_DOCUMENT_BATCH = 1000;

export async function nextDocumentNumbers(
  db: Db,
  prefix: DocumentPrefix,
  date: DateString,
  count = 1,
): Promise<string[]> {
  if (!Number.isInteger(count) || count < 1 || count > MAX_DOCUMENT_BATCH) {
    throw new RangeError(
      `Jumlah nomor dokumen harus bilangan bulat antara 1 dan ${String(MAX_DOCUMENT_BATCH)}`,
    );
  }

  const compactDate = date.replaceAll('-', '');
  const counterKey = `${prefix}-${compactDate}`;

  const rows = await db.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "document_counters" ("key", "value", "updatedAt")
    VALUES (${counterKey}, ${count}, now())
    ON CONFLICT ("key")
    DO UPDATE SET "value" = "document_counters"."value" + ${count}, "updatedAt" = now()
    RETURNING "value"
  `;

  const endValue = rows[0]?.value;
  if (endValue === undefined) {
    throw new Error(`Gagal menghasilkan nomor dokumen untuk ${counterKey}`);
  }

  const startValue = endValue - count + 1;
  return Array.from({ length: count }, (_, idx) =>
    buildDocumentNumber(prefix, date, startValue + idx),
  );
}
