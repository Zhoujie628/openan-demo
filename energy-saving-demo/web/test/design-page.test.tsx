// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The design page: the fixed sections of the design doc and the worked example the algorithm page shows.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DesignPage } from '../src/pages/design'
import { LangProvider } from '../src/lib/i18n'
import { cleanup, flush, q, qa, render, setupDom } from './dom'

const example = {
  prices: [0.2, 0.3, 0.5, 0.9, 0.8, 0.4],
  stages: ['LOW', 'LOW', 'FLAT', 'PEAK', 'PEAK', 'FLAT'],
  chargeMin: 120,
  dischargeMin: 60,
  granularity: 1,
}
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let exampleReply: () => Response

beforeEach(() => {
  setupDom()
  localStorage.setItem('lang', 'en')
  exampleReply = () => json(example)
  vi.stubGlobal('fetch', vi.fn(async () => exampleReply()))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const page = () =>
  render(
    <LangProvider initial="en">
      <DesignPage />
    </LangProvider>,
  )

describe('DesignPage', () => {
  it('shows the ten sections of the design', async () => {
    const c = page()
    const titles = qa('section', c).map((s) => s.getAttribute('aria-label'))
    expect(titles).toEqual([
      'Scope: UC2 only',
      'Page layout',
      'How it is built',
      'Algorithm 1: task dispatch dialog',
      'Algorithm 2: charge/discharge strategy',
      'What was used',
      'API',
      'Data',
      'Design versus what was built',
      'Using the test data',
    ])
    expect(c.textContent).toContain('§1')
    expect(c.textContent).toContain('§10')
    await flush() // the worked example of the last section settles here
  })

  it('describes the page layout and the architecture with the real versions of the dependencies', async () => {
    const c = page()
    expect(c.textContent).toContain('Title bar: Energy-Saving Agent, clock')
    expect(c.textContent).toContain('Overall energy statistics')
    expect(c.textContent).toContain('Central city map')
    expect(c.textContent).toContain('React page, hash router')
    expect(c.textContent).toContain('Fastify server')
    expect(c.textContent).toContain('SQLite file')
    // The versions come from the two package.json files, without the ^ range marker.
    expect(c.textContent).toMatch(/React.*\d+\.\d+\.\d+/)
    expect(c.textContent).not.toContain('^19')
    expect(c.textContent).toContain('node:sqlite')
    await flush()
  })

  it('lists the ten steps of the dispatch dialog and the eight steps of the algorithm', async () => {
    const c = page()
    expect(c.textContent).toContain('User clicks Send')
    expect(c.textContent).toContain('Click a recommended question')
    expect(c.textContent).toContain('Group the latest price batch by day')
    expect(c.textContent).toContain('Merge neighbouring slots with the same stage')
    await flush()
  })

  it('lists the API and the tables', async () => {
    const c = page()
    expect(c.textContent).toContain('/api/energy-saving/dashboard/energy-summary')
    expect(c.textContent).toContain('/api/test-data/:id/preview')
    expect(c.textContent).toContain('price_data')
    expect(c.textContent).toContain('test_dataset')
    await flush()
  })

  it('says it is loading the worked example, then shows the stages it chose', async () => {
    const c = page()
    expect(c.textContent).toContain('Loading…')
    await flush()
    expect(q('svg[role="img"]', c).getAttribute('aria-label')).toBe('Design doc example: 24 hourly prices, coloured by chosen stage')
    expect(c.textContent).toContain('the algorithm picks 2 PEAK slots and 2 LOW slots')
    expect(c.textContent).toContain('Charge 120 min, discharge 60 min')
    expect(qa('rect', c).length).toBe(6) // one bar per price
  })

  it('shows the failure of the worked example', async () => {
    exampleReply = () => new Response('{"detail":"the algorithm example is not available"}', { status: 503 })
    const c = page()
    await flush()
    expect(q('[role="alert"]', c).textContent).toContain('the algorithm example is not available')
  })
})
