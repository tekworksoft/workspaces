/**
 * Spreadsheet applications evaluate cells that start with these characters as
 * formulas. Prefixing a single quote neutralises them (OWASP CSV injection guidance).
 */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function neutralizeSpreadsheetValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str =
    typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint'
        ? value.toString()
        : value instanceof Date
          ? value.toISOString()
          : JSON.stringify(value);
  return FORMULA_PREFIX.test(str) ? `'${str}` : str;
}

export function toCsvCell(value: unknown): string {
  const safe = neutralizeSpreadsheetValue(value);
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [headers, ...rows].map((row) => row.map(toCsvCell).join(',')).join('\r\n');
}
