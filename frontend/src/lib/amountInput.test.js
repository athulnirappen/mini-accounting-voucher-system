import { describe, expect, it } from 'vitest';
import { formatTyping } from './amountInput.js';

// formatTyping(text, caret) -> { text, caret }: separators while typing, caret kept
// after the same digit.
describe('thousand separators while typing', () => {
  it('groups the whole part and keeps what is typed after the dot', () => {
    expect(formatTyping('1234', 4)).toEqual({ text: '1,234', caret: 5 });
    expect(formatTyping('1234567.8', 9)).toEqual({ text: '1,234,567.8', caret: 11 });
    expect(formatTyping('1234.', 5)).toEqual({ text: '1,234.', caret: 6 });
    expect(formatTyping('.5', 2)).toEqual({ text: '0.5', caret: 3 });
  });

  it('drops characters that cannot be part of an amount', () => {
    expect(formatTyping('12a34', 3)).toEqual({ text: '1,234', caret: 3 });
    expect(formatTyping('1.2.3', 5)).toEqual({ text: '1.23', caret: 4 });
    expect(formatTyping('1.239', 5)).toEqual({ text: '1.23', caret: 4 });
  });

  it('keeps the caret after the same digit when a separator appears or goes', () => {
    // typing "5" in the middle of "1,234" at caret 2 -> "15234" caret 2 -> "15,234"
    expect(formatTyping('1,5234', 3)).toEqual({ text: '15,234', caret: 2 });
    // deleting the "2" of "1,234" -> "1,34" caret 2 -> "134" caret 1
    expect(formatTyping('1,34', 2)).toEqual({ text: '134', caret: 1 });
    expect(formatTyping('', 0)).toEqual({ text: '', caret: 0 });
  });

  it('drops leading zeros of the whole part', () => {
    expect(formatTyping('0012', 4)).toEqual({ text: '12', caret: 2 });
    expect(formatTyping('0', 1)).toEqual({ text: '0', caret: 1 });
  });
});
