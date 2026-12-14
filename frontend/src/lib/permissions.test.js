import { describe, expect, it } from 'vitest';
import { can, visibleMenu } from './permissions.js';

const MENU = [
  { label: 'Dashboard', to: '/' },
  { label: 'Vouchers', to: '/vouchers', perm: 'voucher.view' },
  {
    label: 'Masters',
    children: [
      { label: 'Accounts', to: '/masters/accounts', perm: 'master.view' },
      { label: 'Users', to: '/admin/users', perm: 'user.manage' },
    ],
  },
  { label: 'Admin', children: [{ label: 'Roles', to: '/admin/roles', perm: 'user.manage' }] },
];

describe('can()', () => {
  it('needs every key listed', () => {
    expect(can(['a', 'b'], 'a')).toBe(true);
    expect(can(['a', 'b'], 'a', 'b')).toBe(true);
    expect(can(['a'], 'a', 'b')).toBe(false);
    expect(can([], 'a')).toBe(false);
    expect(can(undefined, 'a')).toBe(false);
  });
});

describe('visibleMenu()', () => {
  it('keeps items the user may open and drops empty groups', () => {
    const menu = visibleMenu(MENU, ['voucher.view', 'master.view']);
    expect(menu.map((m) => m.label)).toEqual(['Dashboard', 'Vouchers', 'Masters']);
    expect(menu[2].children.map((c) => c.label)).toEqual(['Accounts']);
  });
  it('shows everything to a user with every key', () => {
    const menu = visibleMenu(MENU, ['voucher.view', 'master.view', 'user.manage']);
    expect(menu.map((m) => m.label)).toEqual(['Dashboard', 'Vouchers', 'Masters', 'Admin']);
  });
});
