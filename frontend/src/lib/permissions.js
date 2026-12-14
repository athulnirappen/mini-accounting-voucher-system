// Permission keys come from the session (the user's role in the CURRENT branch).
// The server checks them again on every request; the UI only hides what would fail.

export const can = (permissions, ...keys) =>
  Array.isArray(permissions) && keys.every((k) => permissions.includes(k));

// Menu items with `perm` need that key. Groups without any visible child are dropped.
export function visibleMenu(menu, permissions) {
  return menu
    .map((item) =>
      item.children
        ? { ...item, children: item.children.filter((c) => !c.perm || can(permissions, c.perm)) }
        : item,
    )
    .filter((item) =>
      item.children ? item.children.length > 0 : !item.perm || can(permissions, item.perm),
    );
}
