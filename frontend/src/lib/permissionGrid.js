// The Admin's permission tick grid: rows = modules, columns = actions.
// Keys are "module.action" (voucher.create); the server stores and checks them.

const keyOf = (module, action) => `${module}.${action}`;

export function actionColumns(modules) {
  const columns = [];
  for (const m of modules) for (const a of m.actions) if (!columns.includes(a)) columns.push(a);
  return columns;
}

export const toggle = (permissions, key) =>
  permissions.includes(key) ? permissions.filter((k) => k !== key) : [...permissions, key];

function setKeys(permissions, keys, on) {
  if (!on) return permissions.filter((k) => !keys.includes(k));
  return [...permissions, ...keys.filter((k) => !permissions.includes(k))];
}

export const setRow = (permissions, moduleRow, on) =>
  setKeys(
    permissions,
    moduleRow.actions.map((a) => keyOf(moduleRow.module, a)),
    on,
  );

export const setColumn = (permissions, modules, action, on) =>
  setKeys(
    permissions,
    modules.filter((m) => m.actions.includes(action)).map((m) => keyOf(m.module, action)),
    on,
  );
