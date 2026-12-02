// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The avatar menu at the bottom of the page: the apps of the domain, the language choice, hiding it with Alt+M.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppSwitcher from './components/AppSwitcher';
import { lang, setLang, tr } from './i18n';
import { button, cleanup, click, flush, keyDown, mouseDown, q, qa, render, setupDom, tick } from '../test/dom.testlib';

// Choosing a language reloads the page in the browser; here the choice itself is what is checked.
vi.mock('./i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./i18n')>();
  return { ...actual, setLang: vi.fn() };
});

beforeEach(() => {
  setupDom();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('AppSwitcher', () => {
  it('is one round avatar button that opens the menu of apps', async () => {
    const c = render(<AppSwitcher />);
    const trigger = q('.appsw-btn', c);
    expect(trigger.getAttribute('aria-label')).toBe(tr('Menu'));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(c.querySelector('.appsw-menu')).toBeNull();
    await click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = q('.appsw-menu', c);
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.textContent).toContain(tr('Apps'));
    expect(menu.textContent).toContain(tr('Energy-Saving UC'));
    expect(menu.textContent).toContain(tr('Dashboard, task dispatch, test data'));
    expect(menu.textContent).toContain(tr('Save Strategy'));
    expect(menu.textContent).toContain(tr('Charge/discharge plan, Deployment export'));
  });

  it('marks this app as the current one and links to the other', async () => {
    const c = render(<AppSwitcher />);
    await click(q('.appsw-btn', c));
    const links = qa('[role="menuitem"]', c).filter((el) => el.tagName === 'A');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/dashboard/', '/strategy/']);
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    expect(links[1].textContent).toContain('✓');
  });

  it('closes again on a second press and on Escape', async () => {
    const c = render(<AppSwitcher />);
    await click(q('.appsw-btn', c));
    await click(q('.appsw-btn', c));
    expect(c.querySelector('.appsw-menu')).toBeNull();
    await click(q('.appsw-btn', c));
    expect(c.querySelector('.appsw-menu')).toBeTruthy();
    await keyDown(window, 'Escape');
    expect(c.querySelector('.appsw-menu')).toBeNull();
  });

  it('closes when the user clicks somewhere else, but not inside the menu', async () => {
    const c = render(<AppSwitcher />);
    await click(q('.appsw-btn', c));
    await mouseDown(q('.appsw-menu', c));
    expect(c.querySelector('.appsw-menu')).toBeTruthy();
    await mouseDown(document.body);
    expect(c.querySelector('.appsw-menu')).toBeNull();
  });

  it('offers English and Chinese and keeps the choice for the next load', async () => {
    const c = render(<AppSwitcher />);
    await click(q('.appsw-btn', c));
    const radios = qa('[role="menuitemradio"]', c);
    expect(radios.length).toBe(2);
    expect(radios[0].textContent).toContain('English');
    expect(radios[1].textContent).toContain('中文');
    expect(radios[lang === 'zh' ? 1 : 0].getAttribute('aria-checked')).toBe('true');
    const other = lang === 'zh' ? 'en' : 'zh';
    await click(button(other === 'en' ? 'English' : '中文', c));
    expect(setLang).toHaveBeenCalledWith(other); // the other page reads the same key from the browser
  });

  it('hides itself from the menu and says how to bring it back for a moment', async () => {
    vi.useFakeTimers();
    const c = render(<AppSwitcher />);
    await click(q('.appsw-btn', c));
    await click(button(tr('Hide avatar button'), c));
    expect(c.querySelector('.appsw-btn')).toBeNull();
    const note = q('.appsw-note', c);
    expect(note.getAttribute('role')).toBe('status');
    expect(note.textContent).toContain(tr('Avatar button hidden.'));
    expect(note.textContent).toContain('Alt+M');
    expect(localStorage.getItem('avatar-hidden')).toBe('1');
    await tick(4000);
    expect(c.querySelector('.appsw-note')).toBeNull();
  });

  it('comes back with Alt+M and goes away again with it', async () => {
    const c = render(<AppSwitcher />);
    await keyDown(window, 'm', { altKey: true, code: 'KeyM' });
    expect(c.querySelector('.appsw-btn')).toBeNull();
    expect(localStorage.getItem('avatar-hidden')).toBe('1');
    await keyDown(window, 'm', { altKey: true, code: 'KeyM' });
    expect(q('.appsw-btn', c)).toBeTruthy();
    expect(localStorage.getItem('avatar-hidden')).toBe('0');
  });

  it('ignores other shortcuts', async () => {
    const c = render(<AppSwitcher />);
    await keyDown(window, 'm', { altKey: true, ctrlKey: true, code: 'KeyM' });
    await keyDown(window, 'm', { altKey: true, shiftKey: true, code: 'KeyM' });
    await keyDown(window, 'x', { altKey: true, code: 'KeyX' });
    expect(q('.appsw-btn', c)).toBeTruthy();
  });

  it('starts hidden when it was hidden before', () => {
    localStorage.setItem('avatar-hidden', '1');
    const c = render(<AppSwitcher />);
    expect(c.querySelector('.appsw-btn')).toBeNull();
  });

  it('stays usable when the browser blocks local storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const c = render(<AppSwitcher />);
    expect(q('.appsw-btn', c)).toBeTruthy();
    await click(q('.appsw-btn', c));
    await flush();
    expect(c.querySelector('.appsw-menu')).toBeTruthy();
  });
});
