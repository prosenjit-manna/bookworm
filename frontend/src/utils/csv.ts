// CSV files made in the browser (T-11.18): the same rows and columns as the table on screen.

/** One cell: quoted when it holds a comma, quote or line break; formula-looking text escaped. */
function cell(value: string | number): string {
  let text = String(value);
  // A leading = + - @ would run as a formula in spreadsheets (CSV injection).
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** CSV text with a header row, CRLF line ends (RFC 4180). */
export function toCsv(header: string[], rows: (string | number)[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Saves the text as a .csv file. A BOM lets Excel read UTF-8 (₹, accents) correctly. */
export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
