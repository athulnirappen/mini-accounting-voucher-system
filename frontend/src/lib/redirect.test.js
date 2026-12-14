import { describe, expect, it } from 'vitest';
import { loginPathFor, safeNext } from './redirect.js';

describe('return to the same page after logging in again', () => {
  it('keeps in-app paths with their query string', () => {
    expect(safeNext('/vouchers?type=SI&page=2')).toBe('/vouchers?type=SI&page=2');
    expect(loginPathFor({ pathname: '/reports/trial-balance', search: '?asOf=2026-06-30' })).toBe(
      '/login?next=%2Freports%2Ftrial-balance%3FasOf%3D2026-06-30',
    );
  });
  it('never redirects off the site', () => {
    for (const bad of [
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      'javascript:alert(1)',
      '',
      null,
    ]) {
      expect(safeNext(bad)).toBe('/');
    }
  });
  it('does not loop back to the login page', () => {
    expect(safeNext('/login?next=/x')).toBe('/');
    expect(loginPathFor({ pathname: '/login', search: '' })).toBe('/login');
  });
});
