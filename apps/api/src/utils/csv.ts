const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const UTF8_BOM = '\uFEFF';

export type CsvPrimitive = string | number | boolean | null | undefined;
export type CsvRowCells = ReadonlyArray<CsvPrimitive>;

export interface CsvColumn<T> {
  header: string;
  value: (row: T, index: number) => CsvPrimitive;
}

export interface CsvReportOptions<T> {
  title: string;
  subtitle?: string;
  metadataTitle?: string;
  metadataHeaders?: CsvRowCells;
  metadataRows: ReadonlyArray<CsvRowCells>;
  summaryTitle?: string;
  summaryHeaders?: CsvRowCells;
  summaryRows?: ReadonlyArray<CsvRowCells>;
  dataSectionTitle?: string;
  columns: ReadonlyArray<CsvColumn<T>>;
  rows: ReadonlyArray<T>;
  emptyMessage?: string;
  footerRow?: CsvRowCells;
}

export function sanitizeCsvCell(raw: string): string {
  if (FORMULA_TRIGGER_REGEX.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function formatCsvField(value: CsvPrimitive): string {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '""';
  }
  const str = typeof value === 'string' ? value : String(value);
  const safe = sanitizeCsvCell(str);
  const escaped = safe.replaceAll('"', '""');
  return `"${escaped}"`;
}

function padCells(cells: CsvRowCells, width: number): CsvRowCells {
  if (cells.length >= width) {
    return cells;
  }
  return [...cells, ...Array.from({ length: width - cells.length }, () => '')];
}

function formatCsvRow(cells: CsvRowCells, width?: number): string {
  const normalized = width === undefined ? cells : padCells(cells, width);
  return normalized.map((cell) => formatCsvField(cell)).join(',');
}

function formatBlankRow(width: number): string {
  return formatCsvRow([], width);
}

export function toCsv<T>(columns: ReadonlyArray<CsvColumn<T>>, rows: ReadonlyArray<T>): string {
  const headerLine = formatCsvRow(columns.map((col) => col.header));
  const dataLines = rows.map((row, index) =>
    formatCsvRow(columns.map((col) => col.value(row, index))),
  );

  return `${UTF8_BOM}${[headerLine, ...dataLines].join('\r\n')}`;
}

export function toCsvReport<T>(options: CsvReportOptions<T>): string {
  const metadataTitle = options.metadataTitle ?? '[A] INFORMASI LAPORAN';
  const metadataHeaders = options.metadataHeaders ?? ['Parameter Laporan', 'Keterangan'];

  const totalColumns = Math.max(
    options.columns.length,
    metadataHeaders.length,
    options.summaryHeaders?.length ?? 0,
    options.footerRow?.length ?? 0,
    ...options.metadataRows.map((r) => r.length),
    ...(options.summaryRows?.map((r) => r.length) ?? []),
    4,
  );

  const lines: string[] = [];

  // Kop Laporan
  lines.push(formatCsvRow([options.title], totalColumns));
  if (options.subtitle) {
    lines.push(formatCsvRow([options.subtitle], totalColumns));
  }

  // Seksi [A] Informasi Laporan ber-heading tabel
  lines.push(formatBlankRow(totalColumns));
  lines.push(formatCsvRow([metadataTitle], totalColumns));
  lines.push(formatCsvRow(metadataHeaders, totalColumns));
  for (const metaRow of options.metadataRows) {
    lines.push(formatCsvRow(metaRow, totalColumns));
  }

  // Seksi [B] Ringkasan Rekapitulasi ber-heading tabel
  if (options.summaryRows && options.summaryRows.length > 0) {
    lines.push(formatBlankRow(totalColumns));
    if (options.summaryTitle) {
      lines.push(formatCsvRow([options.summaryTitle], totalColumns));
    }
    if (options.summaryHeaders && options.summaryHeaders.length > 0) {
      lines.push(formatCsvRow(options.summaryHeaders, totalColumns));
    }
    for (const summaryRow of options.summaryRows) {
      lines.push(formatCsvRow(summaryRow, totalColumns));
    }
  }

  // Seksi [C] Tabel Rincian Data
  lines.push(formatBlankRow(totalColumns));
  if (options.dataSectionTitle) {
    lines.push(formatCsvRow([options.dataSectionTitle], totalColumns));
  }
  lines.push(
    formatCsvRow(
      options.columns.map((col) => col.header),
      totalColumns,
    ),
  );

  if (options.rows.length === 0) {
    lines.push(
      formatCsvRow(
        ['—', options.emptyMessage ?? 'Tidak ada data pada periode dan filter yang dipilih'],
        totalColumns,
      ),
    );
  } else {
    for (let index = 0; index < options.rows.length; index += 1) {
      const row = options.rows[index];
      if (row === undefined) {
        continue;
      }
      lines.push(
        formatCsvRow(
          options.columns.map((col) => col.value(row, index)),
          totalColumns,
        ),
      );
    }

    if (options.footerRow && options.footerRow.length > 0) {
      lines.push(formatCsvRow(options.footerRow, totalColumns));
    }
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}
