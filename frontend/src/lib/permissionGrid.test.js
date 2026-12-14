import { describe, expect, it } from 'vitest';
import { actionColumns, setColumn, setRow, toggle } from './permissionGrid.js';

const MODULES = [
  { module: 'voucher', actions: ['view', 'create', 'post'] },
  { module: 'report', actions: ['view', 'allBranches'] },
  { module: 'user', actions: ['manage'] },
];

describe('permission tick grid', () => {
  it('columns are every action, in first-seen order', () => {
    expect(actionColumns(MODULES)).toEqual(['view', 'create', 'post', 'allBranches', 'manage']);
  });
  it('toggles one key', () => {
    expect(toggle(['voucher.view'], 'voucher.create')).toEqual(['voucher.view', 'voucher.create']);
    expect(toggle(['voucher.view', 'voucher.create'], 'voucher.view')).toEqual(['voucher.create']);
  });
  it('a row: every action of a module on or off', () => {
    expect(setRow(['user.manage'], MODULES[0], true).sort()).toEqual(
      ['user.manage', 'voucher.create', 'voucher.post', 'voucher.view'].sort(),
    );
    expect(setRow(['voucher.view', 'voucher.post', 'report.view'], MODULES[0], false)).toEqual([
      'report.view',
    ]);
  });
  it('a column: one action across the modules that have it', () => {
    expect(setColumn([], MODULES, 'view', true).sort()).toEqual(['report.view', 'voucher.view']);
    expect(
      setColumn(['voucher.view', 'report.view', 'user.manage'], MODULES, 'view', false),
    ).toEqual(['user.manage']);
  });
  it('never duplicates a key', () => {
    expect(
      setRow(['voucher.view'], MODULES[0], true).filter((k) => k === 'voucher.view'),
    ).toHaveLength(1);
  });
});
