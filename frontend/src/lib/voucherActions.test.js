import { describe, expect, it } from 'vitest';
import { availableActions } from './voucherActions.js';

const ALL = ['voucher.edit', 'voucher.post', 'voucher.cancel', 'voucher.delete'];

describe('which actions a voucher offers', () => {
  it('a draft: edit, post, delete; never cancel', () => {
    expect(availableActions({ status: 'Draft' }, ALL)).toEqual({
      edit: true,
      post: true,
      cancel: false,
      delete: true,
    });
  });
  it('posted: edit and cancel; never post or delete', () => {
    expect(availableActions({ status: 'Posted' }, ALL)).toEqual({
      edit: true,
      post: false,
      cancel: true,
      delete: false,
    });
  });
  it('cancelled: nothing', () => {
    expect(availableActions({ status: 'Cancelled' }, ALL)).toEqual({
      edit: false,
      post: false,
      cancel: false,
      delete: false,
    });
  });
  it('each action also needs its permission', () => {
    expect(availableActions({ status: 'Posted' }, ['voucher.edit'])).toMatchObject({
      edit: true,
      cancel: false,
    });
    expect(availableActions({ status: 'Draft' }, ['voucher.delete'])).toEqual({
      edit: false,
      post: false,
      cancel: false,
      delete: true,
    });
    expect(availableActions({ status: 'Draft' }, [])).toEqual({
      edit: false,
      post: false,
      cancel: false,
      delete: false,
    });
  });
});
