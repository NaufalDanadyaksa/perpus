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
  metadataRows: ReadonlyArray<CsvRowCells>;
  columns: ReadonlyArray<CsvColumn<T>>;
  rows: ReadonlyArray<T>;
  summaryTitle?: string;
  summaryRows?: ReadonlyArray<CsvRowCells>;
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
  const str = typeof value === 'string' ? value : String(value);
  const safe = sanitizeCsvCell(str);
  const escaped = safe.replaceAll('"', '""');
  return `"${escaped}"`;
}

function formatCsvRow(cells: CsvRowCells): string {
  return cells.map((cell) => formatCsvField(cell)).join(',');
}

export function toCsv<T>(columns: ReadonlyArray<CsvColumn<T>>, rows: ReadonlyArray<T>): string {
  const headerLine = columns.map((col) => formatCsvField(col.header)).join(',');
  const dataLines = rows.map((row, index) =>
    columns.map((col) => formatCsvField(col.value(row, index))).join(','),
  );

  return `${UTF8_BOM}${[headerLine, ...dataLines].join('\r\n')}`;
}

export function toCsvReport<T>(options: CsvReportOptions<T>): string {
  const lines: string[] = [];

  lines.push(formatCsvRow([options.title]));
  for (const metaRow of options.metadataRows) {
    lines.push(formatCsvRow(metaRow));
  }

  lines.push('');
  lines.push(options.columns.map((col) => formatCsvField(col.header)).join(','));

  for (let index = 0; index < options.rows.length; index += 1) {
    const row = options.rows[index];
    if (row === undefined) {
      continue;
    }
    lines.push(options.columns.map((col) => formatCsvField(col.value(row, index))).join(','));
  }

  if (options.summaryRows && options.summaryRows.length > 0) {
    lines.push('');
    if (options.summaryTitle) {
      lines.push(formatCsvRow([options.summaryTitle]));
    }
    for (const summaryRow of options.summaryRows) {
      lines.push(formatCsvRow(summaryRow));
    }
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}
