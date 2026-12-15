const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const UTF8_BOM = '\uFEFF';

export type CsvPrimitive = string | number | boolean | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvPrimitive;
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

export function toCsv<T>(columns: ReadonlyArray<CsvColumn<T>>, rows: ReadonlyArray<T>): string {
  const headerLine = columns.map((col) => formatCsvField(col.header)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => formatCsvField(col.value(row))).join(','),
  );

  return `${UTF8_BOM}${[headerLine, ...dataLines].join('\r\n')}`;
}
