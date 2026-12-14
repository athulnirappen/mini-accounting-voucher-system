// Form values <-> request bodies for the master screens. Pure, so they are tested.

const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const empty = (v) => v === '' || v === null || v === undefined;
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => !empty(v)));

// An update sends only the fields that changed (optionally only `allowed` ones).
// undefined = a disabled input (react-hook-form leaves those out): not a change.
export function patchBody(before, after, allowed = Object.keys(after)) {
  const body = {};
  for (const key of allowed) {
    if (after[key] === undefined) continue;
    const next = clean(after[key]);
    if (next !== clean(before[key])) body[key] = next;
  }
  return body;
}

// ---- parties --------------------------------------------------------------------------
export const PARTY_EDITABLE = ['code', 'name', 'creditLimit', 'phone', 'email', 'trn', 'isActive'];

export const partyForm = (p = {}) => ({
  type: p.type ?? 'customer',
  code: p.code ?? '',
  name: p.name ?? '',
  creditLimit: p.creditLimit ?? null,
  phone: p.phone ?? '',
  email: p.email ?? '',
  trn: p.trn ?? '',
  isActive: p.isActive ?? true,
});

export const partyBody = (v) =>
  compact({
    type: v.type,
    code: clean(v.code),
    name: clean(v.name),
    creditLimit: v.creditLimit,
    phone: clean(v.phone),
    email: clean(v.email),
    trn: clean(v.trn),
  });

// ---- items ----------------------------------------------------------------------------
export const ITEM_EDITABLE = ['code', 'name', 'price', 'taxId', 'isActive'];

export const itemForm = (it = {}) => ({
  code: it.code ?? '',
  name: it.name ?? '',
  price: it.price ?? null,
  taxId: it.taxId ? String(it.taxId) : '',
  isActive: it.isActive ?? true,
});

// No vatPct: the server copies it from the tax
export const itemBody = (v) =>
  compact({ code: clean(v.code), name: clean(v.name), price: v.price, taxId: v.taxId });

// ---- accounts -------------------------------------------------------------------------
export const ACCOUNT_EDITABLE = ['code', 'name', 'group', 'isCashBank', 'isActive'];

export const accountForm = (a = {}) => ({
  code: a.code ?? '',
  name: a.name ?? '',
  group: a.group ?? 'Asset',
  isCashBank: a.isCashBank ?? false,
  isActive: a.isActive ?? true,
});

export const accountBody = (v) =>
  compact({ code: clean(v.code), name: clean(v.name), group: v.group, isCashBank: v.isCashBank });

// ---- users: one role per branch ------------------------------------------------------
export function branchRolesBody(rows) {
  const branchRoles = rows
    .filter((r) => r.branchId && r.roleId)
    .map(({ branchId, roleId }) => ({ branchId, roleId }));
  if (new Set(branchRoles.map((r) => r.branchId)).size !== branchRoles.length) {
    return { ok: false, message: 'Each branch can have only one role' };
  }
  return { ok: true, branchRoles };
}
