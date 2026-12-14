// Thousand separators while typing (1,234,567.89) without the caret jumping.
// The caret is tracked as "after the n-th kept character", so it stays after the same
// digit when commas are added or removed.

const MAX_DECIMALS = 2;

export function formatTyping(raw, caret = raw.length) {
  // 1. keep digits and the first dot; at most 2 decimals. Count kept chars before the caret.
  let kept = '';
  let before = 0;
  let seenDot = false;
  let decimals = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    let keep = false;
    if (ch >= '0' && ch <= '9') {
      if (!seenDot) keep = true;
      else if (decimals < MAX_DECIMALS) {
        keep = true;
        decimals += 1;
      }
    } else if (ch === '.' && !seenDot) {
      keep = true;
      seenDot = true;
    }
    if (keep) {
      kept += ch;
      if (i < caret) before += 1;
    }
  }

  // 2. tidy the whole part: no leading zeros ("0012" -> "12"), "0" before a bare dot
  let [whole, frac] = seenDot ? kept.split('.') : [kept, undefined];
  let zeros = 0;
  while (whole.length > 1 && whole[0] === '0') {
    whole = whole.slice(1);
    zeros += 1;
  }
  before = Math.max(0, before - Math.min(zeros, before));
  if (seenDot && whole === '') {
    whole = '0';
    before += 1;
  }

  // 3. group the whole part, then put the caret after the same number of kept chars
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const text = seenDot ? `${grouped}.${frac}` : grouped;
  let pos = 0;
  for (let count = 0; pos < text.length && count < before; pos++) {
    if (text[pos] !== ',') count += 1;
  }
  return { text, caret: pos };
}
