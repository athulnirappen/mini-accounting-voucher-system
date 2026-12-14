import { useEffect, useRef } from 'react';

// Keyboard for data entry screens:
//   Enter = next field, Insert = new line, Ctrl+S = save, Esc = close.
// Enter on a button or in a textarea keeps its normal meaning.

const FOCUSABLE =
  'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])';

export function focusNext(container, from) {
  const all = [...container.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.tabIndex !== -1 && el.offsetParent !== null && !el.dataset.skipEnter,
  );
  const next = all[all.indexOf(from) + 1];
  if (next) {
    next.focus();
    if (typeof next.select === 'function' && next.tagName === 'INPUT') next.select();
  }
}

// handlers: { onSave, onInsert, onEscape }; `enabled` false while a dialog is open
export function useEntryKeys(containerRef, handlers, enabled = true) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (e) => {
      const container = containerRef.current;
      if (!container) return;
      const h = latest.current;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        h.onSave?.();
      } else if (e.key === 'Insert') {
        e.preventDefault();
        h.onInsert?.();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        h.onEscape?.();
      } else if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        container.contains(e.target) &&
        (e.target.tagName === 'SELECT' ||
          (e.target.tagName === 'INPUT' && e.target.type !== 'submit'))
      ) {
        e.preventDefault();
        focusNext(container, e.target);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [containerRef, enabled]);
}
