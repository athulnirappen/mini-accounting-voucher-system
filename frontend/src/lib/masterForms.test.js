import { describe, expect, it } from 'vitest';
import {
  branchRolesBody,
  itemBody,
  itemForm,
  partyBody,
  partyForm,
  patchBody,
} from './masterForms.js';

describe('patchBody: an update sends only what changed', () => {
  it('compares field by field, trimming text', () => {
    const before = {
      code: 'C001',
      name: 'Blue Falcon',
      phone: '',
      creditLimit: 500000,
      isActive: true,
    };
    const after = {
      code: 'C001',
      name: ' Blue Falcon Trading ',
      phone: '',
      creditLimit: 600000,
      isActive: true,
    };
    expect(patchBody(before, after)).toEqual({ name: 'Blue Falcon Trading', creditLimit: 600000 });
  });
  it('nothing changed -> empty object', () => {
    expect(patchBody({ a: 'x', b: 1 }, { a: 'x ', b: 1 })).toEqual({});
  });
  it('a disabled input (left out of the form values) is not a change', () => {
    // react-hook-form leaves disabled fields out: a system account's group, for example
    // Object.keys: toEqual would ignore a key whose value is undefined
    expect(
      Object.keys(patchBody({ name: 'Cash', group: 'Asset' }, { name: 'Cash', group: undefined })),
    ).toEqual([]);
  });
  it('can be limited to the fields the server accepts', () => {
    expect(
      patchBody({ type: 'customer', name: 'A' }, { type: 'supplier', name: 'B' }, ['name']),
    ).toEqual({
      name: 'B',
    });
  });
});

describe('party form <-> body', () => {
  it('create body: drops empty optional fields, keeps money in fils', () => {
    expect(
      partyBody({
        type: 'customer',
        code: ' C010 ',
        name: 'New Co',
        creditLimit: null,
        phone: '',
        email: '',
        trn: '1001',
      }),
    ).toEqual({ type: 'customer', code: 'C010', name: 'New Co', trn: '1001' });
  });
  it('form from a saved party fills every field', () => {
    expect(
      partyForm({
        _id: 'p',
        type: 'supplier',
        code: 'S001',
        name: 'N',
        creditLimit: 100,
        isActive: true,
      }),
    ).toEqual({
      type: 'supplier',
      code: 'S001',
      name: 'N',
      creditLimit: 100,
      phone: '',
      email: '',
      trn: '',
      isActive: true,
    });
  });
});

describe('item form <-> body', () => {
  it('price is fils; VAT comes from the tax, so it is never sent', () => {
    expect(itemBody({ code: 'X', name: 'Y', price: 12550, taxId: 't1', vatPct: 5 })).toEqual({
      code: 'X',
      name: 'Y',
      price: 12550,
      taxId: 't1',
    });
    expect(
      itemForm({ code: 'X', name: 'Y', price: 12550, taxId: 't1', vatPct: 5, isActive: false }),
    ).toEqual({
      code: 'X',
      name: 'Y',
      price: 12550,
      taxId: 't1',
      isActive: false,
    });
  });
});

describe('branch roles editor', () => {
  it('drops incomplete rows and reports a branch given twice', () => {
    expect(
      branchRolesBody([
        { branchId: 'b1', roleId: 'r1' },
        { branchId: '', roleId: 'r2' },
        { branchId: 'b2', roleId: '' },
      ]),
    ).toEqual({ ok: true, branchRoles: [{ branchId: 'b1', roleId: 'r1' }] });
    expect(
      branchRolesBody([
        { branchId: 'b1', roleId: 'r1' },
        { branchId: 'b1', roleId: 'r2' },
      ]),
    ).toEqual({ ok: false, message: 'Each branch can have only one role' });
  });
});
