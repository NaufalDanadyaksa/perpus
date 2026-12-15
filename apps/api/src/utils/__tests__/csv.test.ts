import { describe, expect, it } from 'vitest';
import { sanitizeCsvCell, toCsv, type CsvColumn } from '../csv.js';

describe('CSV export utility (formula injection sanitization & RFC 4180 escaping)', () => {
  it('prefixes cells starting with formula triggers (=, +, -, @, tab, CR) with single quote', () => {
    expect(sanitizeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@HYPERLINK("x")')).toBe('\'@HYPERLINK("x")');
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('\r=1+1')).toBe("'\r=1+1");
    expect(sanitizeCsvCell('Laskar Pelangi')).toBe('Laskar Pelangi');
  });

  it('produces UTF-8 BOM, CRLF line endings, and escapes commas & double quotes', () => {
    interface SampleRow {
      title: string;
      notes: string | null;
      amount: number;
    }

    const columns: CsvColumn<SampleRow>[] = [
      { header: 'Judul', value: (r) => r.title },
      { header: 'Catatan', value: (r) => r.notes },
      { header: 'Nominal', value: (r) => r.amount },
    ];

    const csv = toCsv(columns, [
      { title: 'Buku "Klasik", Jilid 1', notes: '=SUM(A1)', amount: 10000 },
      { title: 'Normal', notes: null, amount: 0 },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toEqual([
      '"Judul","Catatan","Nominal"',
      '"Buku ""Klasik"", Jilid 1","\'=SUM(A1)","10000"',
      '"Normal","","0"',
    ]);
  });
});
