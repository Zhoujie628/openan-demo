// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The language of the page at run time: the choice is read from the browser, kept there, and a change reloads the page.
// The browser storage and reload are stubbed here, so no page is really reloaded.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLang, lang, setLang, tr, trMsg } from './i18n';

let store: Record<string, string>;
let reload: ReturnType<typeof vi.fn>;

const storage = (over: Partial<Storage> = {}) => ({
  getItem: (key: string) => (key in store ? store[key] : null),
  setItem: (key: string, value: string) => {
    store[key] = value;
  },
  removeItem: (key: string) => {
    delete store[key];
  },
  clear: () => {
    store = {};
  },
  key: () => null,
  length: 0,
  ...over,
});

beforeEach(() => {
  store = {};
  reload = vi.fn();
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('location', { reload });
});
afterEach(() => vi.unstubAllGlobals());

describe('the language of the page', () => {
  it('is Chinese unless English was chosen', () => {
    expect(getLang()).toBe('zh');
    store.lang = 'zh';
    expect(getLang()).toBe('zh');
    store.lang = 'en';
    expect(getLang()).toBe('en');
    expect(lang).toBe('zh'); // read once per load, before any choice is made
  });

  it('ignores a stored value that is not a language', () => {
    store.lang = 'de';
    expect(getLang()).toBe('zh');
  });

  it('reads Chinese when the browser blocks storage', () => {
    vi.stubGlobal(
      'localStorage',
      storage({
        getItem: () => {
          throw new Error('blocked');
        },
      }),
    );
    expect(getLang()).toBe('zh');
  });

  it('keeps the choice and reloads the page so every text is read again', () => {
    setLang('en');
    expect(store.lang).toBe('en');
    expect(reload).toHaveBeenCalledTimes(1);
    setLang('zh');
    expect(store.lang).toBe('zh');
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('still reloads when the browser blocks storage', () => {
    vi.stubGlobal(
      'localStorage',
      storage({
        setItem: () => {
          throw new Error('blocked');
        },
      }),
    );
    expect(() => setLang('en')).not.toThrow();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('the texts', () => {
  it('translates a known text and keeps an unknown one', () => {
    expect(tr('Save schedule')).toBe('保存时间安排');
    expect(tr('A text nobody translated')).toBe('A text nobody translated');
  });

  it('fills the placeholders, and leaves an unknown one alone', () => {
    expect(tr('{n} price rows per day', { n: 96 })).toBe('每天 96 行电价');
    expect(tr('{n} price rows per day')).toBe('每天 {n} 行电价');
  });

  it('translates each part of a message of the server', () => {
    expect(trMsg('Import succeeded, strategy auto-generated; 2 rows')).toBe('导入成功，已自动生成策略; 2 rows');
  });
});
