// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The console shell: the backend pill, the clock, and the page under them.

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { tr } from './i18n';
import { cleanup, flush, q, render, setupDom, tick } from '../test/dom.testlib';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });
const config = { standby_duration: 120, discharge_duration: 60, price_granularity: 1 };

let health: () => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  setupDom();
  health = async () => new Response('{"ok":true}', { status: 200 });
  fetchMock = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/api/health')) return health();
    if (u.endsWith('/api/config')) return json(config);
    if (u.includes('/api/network-elements')) return json([]);
    if (u.includes('/api/price/latest')) return json([]);
    if (u.includes('/api/strategy/latest')) return json([]);
    return json({});
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('App', () => {
  it('says it is connecting, then that the system is online', async () => {
    const c = render(<App />);
    expect(c.textContent).toContain(tr('Connecting…'));
    await flush();
    expect(q('.system-pill', c).textContent).toContain(tr('System online'));
    expect(q('.system-pill', c).getAttribute('class')).toContain('up');
  });

  it('says the backend is offline when the health check answers an error', async () => {
    health = async () => json({ ok: false }, { status: 503 });
    const c = render(<App />);
    await flush();
    expect(q('.system-pill', c).textContent).toContain(tr('Backend offline'));
    expect(q('.system-pill', c).getAttribute('class')).toContain('down');
  });

  it('says the backend is offline when the health check cannot be made at all', async () => {
    health = async () => {
      throw new Error('network down');
    };
    const c = render(<App />);
    await flush();
    expect(q('.system-pill', c).textContent).toContain(tr('Backend offline'));
  });

  it('checks the backend again every fifteen seconds', async () => {
    vi.useFakeTimers();
    const c = render(<App />);
    await flush();
    const checks = () => fetchMock.mock.calls.filter((call) => String(call[0]).endsWith('/api/health')).length;
    expect(checks()).toBe(1);
    await tick(15000);
    expect(checks()).toBe(2);
    health = async () => json({ ok: false }, { status: 500 });
    await tick(15000);
    expect(q('.system-pill', c).textContent).toContain(tr('Backend offline'));
  });

  it('keeps the clock going every second, with the date and the weekday', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 4, 9, 5, 30));
    const c = render(<App />);
    await flush();
    const clock = () => q('time.clock', c).textContent;
    expect(clock()).toContain('2026-03-04 09:05:30');
    expect(clock()).toContain(tr('Wednesday'));
    await tick(1000);
    expect(clock()).toContain('2026-03-04 09:05:31');
  });

  it('shows the strategy page and the avatar button under the title bar', async () => {
    const c = render(<App />);
    await flush();
    expect(q('.screen-title', c).textContent).toBe(tr('Energy-Saving UC'));
    expect(q('main.page', c)).toBeTruthy();
    expect(q('.appsw-btn', c)).toBeTruthy();
  });

  it('mounts the page into #root from the entry point', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    await act(async () => { await import('./main'); });
    await flush();
    expect(document.getElementById('root')?.textContent).toContain(tr('Energy-Saving UC'));
    expect(document.title).toBe(tr('Save Strategy'));
    expect(document.documentElement.lang).toMatch(/zh-CN|en/);
  });
});
