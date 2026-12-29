import { describe, expect, it } from 'vitest';
import { sanitizeCsvCell, toCsv, toCsvReport, type CsvColumn } from '../csv.js';

function countCsvColumns(line: string): number {
  let columns = 1;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      columns += 1;
    }
  }
  return columns;
}

describe('CSV export utility (formula injection sanitization, native numbers & rectangular grid)', () => {
  it('prefixes string cells starting with formula triggers (=, +, -, @, tab, CR) with single quote', () => {
    expect(sanitizeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@HYPERLINK("x")')).toBe('\'@HYPERLINK("x")');
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('\r=1+1')).toBe("'\r=1+1");
    expect(sanitizeCsvCell('Laskar Pelangi')).toBe('Laskar Pelangi');
  });

  it('produces UTF-8 BOM, CRLF line endings, unquoted numeric cells, and RFC 4180 string escaping', () => {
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
      '"Buku ""Klasik"", Jilid 1","\'=SUM(A1)",10000',
      '"Normal","",0',
    ]);
  });

  it('builds a rectangular multi-section CSV report with uniform column counts, table headings, native numbers, and TOTAL footer', () => {
    interface Row {
      name: string;
      amount: number;
    }

    const csv = toCsvReport<Row>({
      title: 'LAPORAN CONTOH',
      subtitle: 'Perpustakaan Digital — Jl. Aksara 12',
      metadataTitle: '[A] INFORMASI LAPORAN',
      metadataHeaders: ['Parameter Laporan', 'Keterangan'],
      metadataRows: [
        ['Perpustakaan', '=Pustaka'],
        ['Periode', '1 Des 2026 s/d 31 Des 2026'],
      ],
      summaryTitle: '[B] RINGKASAN',
      summaryHeaders: ['Kategori', 'Jumlah', 'Total Nominal (Rp)', 'Terformat'],
      summaryRows: [['TOTAL', 2, 10000, 'Rp 10.000']],
      dataSectionTitle: '[C] DAFTAR RINCIAN',
      columns: [
        { header: 'No.', value: (_r, idx) => idx + 1 },
        { header: 'Nama', value: (r) => r.name },
        { header: 'Nominal (Rp)', value: (r) => r.amount },
        { header: 'Status', value: () => 'Lunas' },
      ],
      rows: [
        { name: 'Nadia', amount: 4000 },
        { name: '+Alert', amount: 6000 },
      ],
      footerRow: ['TOTAL', '2 data', 10000, ''],
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');

    // Setiap baris wajib memiliki jumlah kolom yang persis sama (4 kolom)
    for (const line of lines) {
      expect(countCsvColumns(line)).toBe(4);
    }

    expect(lines).toEqual([
      '"LAPORAN CONTOH","","",""',
      '"Perpustakaan Digital — Jl. Aksara 12","","",""',
      '"","","",""',
      '"[A] INFORMASI LAPORAN","","",""',
      '"Parameter Laporan","Keterangan","",""',
      '"Perpustakaan","\'=Pustaka","",""',
      '"Periode","1 Des 2026 s/d 31 Des 2026","",""',
      '"","","",""',
      '"[B] RINGKASAN","","",""',
      '"Kategori","Jumlah","Total Nominal (Rp)","Terformat"',
      '"TOTAL",2,10000,"Rp 10.000"',
      '"","","",""',
      '"[C] DAFTAR RINCIAN","","",""',
      '"No.","Nama","Nominal (Rp)","Status"',
      '1,"Nadia",4000,"Lunas"',
      '2,"\'+Alert",6000,"Lunas"',
      '"TOTAL","2 data",10000,""',
    ]);
  });

  it('renders an explicit empty message row when report has zero data rows', () => {
    const csv = toCsvReport<{ id: string }>({
      title: 'LAPORAN KOSONG',
      metadataRows: [['Periode', '1 Des 2026']],
      dataSectionTitle: '[C] DAFTAR RINCIAN',
      columns: [
        { header: 'No.', value: (_r, idx) => idx + 1 },
        { header: 'Kode', value: (r) => r.id },
        { header: 'Catatan', value: () => '—' },
        { header: 'Status', value: () => '—' },
      ],
      rows: [],
      emptyMessage: 'Tidak ada data pada periode ini',
    });

    const lines = csv.slice(1).split('\r\n');
    expect(lines.at(-1)).toBe('"—","Tidak ada data pada periode ini","",""');
    for (const line of lines) {
      expect(countCsvColumns(line)).toBe(4);
    }
  });
});
