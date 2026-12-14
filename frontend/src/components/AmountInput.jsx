import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { formatTyping } from '../lib/amountInput.js';
import { formatMinor, parseMajor } from '../lib/money.js';

// A money box: shows 1,234,567.89 while typing and on blur, hands the form an integer
// number of fils (or null when empty). Never a float.
export const AmountInput = forwardRef(function AmountInput(
  { value, onChange, onBlur, className = '', invalid = false, ...rest },
  outerRef,
) {
  const inputRef = useRef(null);
  const caret = useRef(null);
  const [text, setText] = useState(() => formatMinor(value));
  const [shownValue, setShownValue] = useState(value);

  // The value changed from outside (an item was picked, the form was reset):
  // show it, unless it is just what the user is typing.
  if (value !== shownValue) {
    setShownValue(value);
    const typed = parseMajor(text);
    if (!typed.ok || typed.minor !== (value ?? null)) setText(formatMinor(value));
  }

  useLayoutEffect(() => {
    if (caret.current !== null && inputRef.current === document.activeElement) {
      inputRef.current.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  }, [text]);

  const setRefs = (el) => {
    inputRef.current = el;
    if (typeof outerRef === 'function') outerRef(el);
    else if (outerRef) outerRef.current = el;
  };

  return (
    <input
      ref={setRefs}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-invalid={invalid || undefined}
      className={`input num text-right ${invalid ? 'input-error' : ''} ${className}`}
      value={text}
      onChange={(e) => {
        const next = formatTyping(e.target.value, e.target.selectionStart ?? e.target.value.length);
        caret.current = next.caret;
        setText(next.text);
        const parsed = parseMajor(next.text);
        if (parsed.ok) {
          setShownValue(parsed.minor);
          onChange?.(parsed.minor);
        }
      }}
      onBlur={(e) => {
        const parsed = parseMajor(text);
        if (parsed.ok) setText(formatMinor(parsed.minor));
        onBlur?.(e);
      }}
      {...rest}
    />
  );
});
