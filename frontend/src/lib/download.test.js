import { describe, expect, it } from 'vitest';
import { filenameFromDisposition } from './download.js';

describe('download file name from Content-Disposition', () => {
  it('reads the quoted or bare filename', () => {
    expect(
      filenameFromDisposition('attachment; filename="trial-balance-2026-06-30.csv"', 'x'),
    ).toBe('trial-balance-2026-06-30.csv');
    expect(filenameFromDisposition('attachment; filename=day-book.xlsx', 'x')).toBe(
      'day-book.xlsx',
    );
  });
  it('falls back when missing, and never returns a path', () => {
    expect(filenameFromDisposition(null, 'report.csv')).toBe('report.csv');
    expect(filenameFromDisposition('attachment; filename="../../evil.csv"', 'x')).toBe('evil.csv');
  });
});
