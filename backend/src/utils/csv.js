import { fromMinor } from './money.js';

// A text cell starting with one of these is run as a formula by Excel ("CSV injection").
// Prefixing ' makes Excel show it as text. Money cells are numbers, so "-12.00" is left alone.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value, type) {
  if (value === null || value === undefined) return '';
  let text = type === 'money' ? fromMinor(value) : String(value);
  if (type !== 'money' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n']/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// { columns: [{ label, type }], rows: [[...]] } -> CSV text. The BOM tells Excel it is UTF-8.
export function toCsv({ columns, rows }) {
  const lines = [columns.map((c) => cell(c.label, 'text'))];
  for (const row of rows) lines.push(row.map((v, i) => cell(v, columns[i].type)));
  return `\uFEFF${lines.map((l) => l.join(',')).join('\r\n')}\r\n`;
}
