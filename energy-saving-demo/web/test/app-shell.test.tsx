// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The shell: the hash router, the scaled page box, the footer avatar menu with its Alt+M shortcut and language choice,
// and the entry point that mounts the page.

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { FooterMenu } from '../src/components/dashboard/footer-menu'
import { LangProvider } from '../src/lib/i18n'
import { button, cleanup, click, fire, flush, keyDown, pointerDown, q, qa, render, setupDom, tick } from './dom'

const summary = {
  currentConsumption: 10,
  totalEnergySavingGain: 20,
  metrics: [{ label: 'Energy', value: 1, unit: 'kWh', trend: 'up' }],
  gainDistribution: { totalSaving: 2, unit: 'kWh', modes: [{ name: '5G', value: 1, percent: 100 }] },
}
const kpi = { suggestionCards: [{ label: 'Suggestion', executed: 1, total: 2 }], trendChart: { xAxis: ['Mon'], series: [{ name: 'Suggestion', data: [1] }] } }
const curves = { energyTrend: { xAxis: ['Mon'], series: [{ name: 'Total', data: [1] }] }, priceDischarge: { date: 'd', xAxis: ['00:00'], price: [0.2], discharge: [0] } }
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  setupDom()
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  window.location.hash = ''
  setViewport(800, 600) // a phone: the page keeps its own size and scrolls
  fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes('energy-summary')) return json(summary)
    if (String(url).includes('/kpi')) return json(kpi)
    if (String(url).includes('energy-curves')) return json(curves)
    if (String(url).includes('/api/test-data')) return json([])
    if (String(url).includes('/api/algorithm/example')) return json({ prices: [0.2, 0.9], stages: ['LOW', 'PEAK'], chargeMin: 60, dischargeMin: 30, granularity: 1 })
    return new Response('{}', { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function setViewport(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: h })
}

describe('App', () => {
  it('shows the dashboard at the plain address', async () => {
    const c = render(<App />)
    await flush()
    expect(c.textContent).toContain('Energy-Saving UC')
    expect(c.textContent).toContain('Overall energy statistics')
    expect(c.textContent).toContain('Energy-saving task dispatch')
    expect(c.textContent).toContain('Ecosystem Innovation Under a Three-Tier Architecture')
    expect(q('footer', c)).toBeTruthy()
  })

  it('opens the test data page at #/data', async () => {
    window.location.hash = '#/data'
    const c = render(<App />)
    await flush()
    expect(c.textContent).toContain('Datasets')
    expect(c.textContent).toContain('Create a dataset')
    expect(c.textContent).not.toContain('Overall energy statistics')
  })

  it('opens the design page at #/design', async () => {
    window.location.hash = '#/design'
    const c = render(<App />)
    await flush()
    expect(c.textContent).toContain('Scope: UC2 only')
    expect(c.textContent).toContain('Page layout')
  })

  it('follows a link inside the page and goes back to the top', async () => {
    const scrollTo = vi.fn()
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
    const c = render(<App />)
    await flush()
    window.location.hash = '#/data'
    await fire(window, new HashChangeEvent('hashchange'))
    await flush()
    expect(c.textContent).toContain('Datasets')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
  })

  it('scales the page on a large screen and keeps its own size on a small one', async () => {
    setViewport(1600, 900)
    const c = render(<App />)
    await flush()
    expect(document.documentElement.style.getPropertyValue('--ui-zoom')).toBe('1.111')
    const box = q('body > div > div', c) // the fixed box the scaled page sits in
    expect(box.getAttribute('style')).toContain('position: fixed')

    setViewport(800, 600)
    await fire(window, new Event('resize'))
    await flush()
    expect(document.documentElement.style.getPropertyValue('--ui-zoom')).toBe('1')
    expect(c.querySelector('[style*="position: fixed"]')).toBeNull() // the phones keep the stacked layout
  })

  it('mounts the page into #root from the entry point', async () => {
    document.body.innerHTML = '<div id="root"></div>'
    await act(async () => { await import('../src/main') })
    await flush()
    expect(document.getElementById('root')?.textContent).toContain('Energy-Saving UC')
  })
})

describe('FooterMenu', () => {
  const wrap = (route: 'dashboard' | 'data' | 'design' = 'dashboard', lang: 'en' | 'zh' = 'en') => render(
    <LangProvider initial={lang}>
      <FooterMenu route={route} />
    </LangProvider>,
  )

  it('is one round avatar button that opens the menu upward', async () => {
    const c = wrap()
    const trigger = q('[aria-label="Menu"]', c)
    expect(trigger).toBeTruthy()
    await pointerDown(trigger) // the menu opens on a pointer press
    await flush()
    expect(q('[role="menu"]').textContent).toContain('Pages')
  })

  it('lists the pages, the two apps and the current ones marked', async () => {
    const c = wrap('data')
    await pointerDown(q('[aria-label="Menu"]', c))
    await flush()
    const menu = q('[role="menu"]')
    expect(menu.textContent).toContain('Dashboard')
    expect(menu.textContent).toContain('Test data')
    expect(menu.textContent).toContain('Design')
    expect(menu.textContent).toContain('Energy-Saving UC')
    expect(menu.textContent).toContain('Save Strategy')
    expect(menu.textContent).toContain('Dashboard, task dispatch, test data')
    expect(menu.textContent).toContain('Charge/discharge plan, Deployment export')
    expect(menu.textContent).toContain('Language')
    expect(menu.textContent).toContain('English')
    expect(menu.textContent).toContain('中文')
    // The link of the page the user is on is the current one.
    const current = [...menu.querySelectorAll('[aria-current="page"]')].map((a) => a.getAttribute('href'))
    expect(current).toContain('#/data')
    expect(qa('[role="menu"] a[href="#/"]', menu).length).toBe(1)
  })

  it('switches the language of both apps', async () => {
    const c = wrap()
    await pointerDown(q('[aria-label="Menu"]', c))
    await flush()
    await click(button('中文'))
    await flush()
    expect(localStorage.getItem('lang')).toBe('zh')
    expect(document.documentElement.lang).toBe('zh-CN')
    await pointerDown(q('[aria-label="Menu"]', c))
    await flush()
    const chosen = q('[role="menuitemradio"][aria-checked="true"]')
    expect(chosen.textContent).toContain('中文')
  })

  it('hides itself and says how to bring it back', async () => {
    vi.useFakeTimers()
    const c = wrap()
    await pointerDown(q('[aria-label="Menu"]', c))
    await flush()
    await click(button('Hide avatar button'))
    await flush()
    expect(c.querySelector('[aria-label="Menu"]')).toBeNull()
    expect(q('footer', c).textContent).toContain('Avatar button hidden.')
    expect(q('footer', c).textContent).toContain('Alt+M')
    expect(localStorage.getItem('avatar-hidden')).toBe('1')
    await tick(4000)
    expect(q('footer', c).textContent).not.toContain('Avatar button hidden.')
    expect(q('footer', c).textContent).toBe('')
  })

  it('comes back with Alt+M, also while typing elsewhere', async () => {
    vi.useFakeTimers()
    const c = wrap()
    await keyDown(window, 'm', { altKey: true, code: 'KeyM' })
    expect(c.querySelector('[aria-label="Menu"]')).toBeNull()
    expect(localStorage.getItem('avatar-hidden')).toBe('1')
    await keyDown(window, 'm', { altKey: true, code: 'KeyM' })
    expect(q('[aria-label="Menu"]', c)).toBeTruthy()
    expect(localStorage.getItem('avatar-hidden')).toBe('0')
  })

  it('ignores Ctrl+Alt+M and Shift+Alt+M', async () => {
    const c = wrap()
    await keyDown(window, 'm', { altKey: true, ctrlKey: true, code: 'KeyM' })
    await keyDown(window, 'm', { altKey: true, shiftKey: true, code: 'KeyM' })
    await keyDown(window, 'x', { altKey: true, code: 'KeyX' })
    expect(q('[aria-label="Menu"]', c)).toBeTruthy()
  })

  it('starts hidden when the choice was hiding it before', () => {
    localStorage.setItem('avatar-hidden', '1')
    const c = wrap()
    expect(c.querySelector('[aria-label="Menu"]')).toBeNull()
  })

  it('stays visible when the browser blocks local storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const c = wrap()
    expect(q('[aria-label="Menu"]', c)).toBeTruthy()
  })
})

