// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The dashboard frames: the three statistics panels (loaded data, loading, failed load), the two fixed drawings of the
// right column, and the title bar with its clock.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArchitecturePanel, AutonomousSavingPanel } from '../src/components/dashboard/ecosystem-panels'
import { EnergyCurvesPanel, EnergySummaryPanel, KpiPanel } from '../src/components/dashboard/side-panels'
import { TopHeader } from '../src/components/dashboard/top-header'
import { LangProvider } from '../src/lib/i18n'
import { button, cleanup, click, flush, q, qa, render, setupDom, tick } from './dom'

const summary = {
  currentConsumption: 48250,
  totalEnergySavingGain: 18.4,
  metrics: [
    { label: '5G energy consumption', value: 21400, unit: 'kWh', trend: 'down' },
    { label: '4G energy consumption', value: 12650, unit: 'kWh', trend: 'up' },
    { label: 'Total energy consumption', value: 34050, unit: 'kWh', trend: 'down' },
  ],
  gainDistribution: {
    totalSaving: 8245.67,
    unit: 'kWh',
    modes: [
      { name: '5G', value: 6665.4, percent: 80.8 },
      { name: '4G', value: 1580.27, percent: 19.2 },
    ],
  },
}
const kpi = {
  suggestionCards: [
    { label: 'Suggestion', executed: 120, total: 150 },
    { label: 'Execution', executed: 118, total: 120 },
    { label: 'Difference', executed: 2, total: 30 },
  ],
  trendChart: {
    xAxis: ['Mon', 'Tue', 'Wed'],
    series: [
      { name: 'Suggestion', data: [10, 20, 30] },
      { name: 'Execution', data: [5, 15, 25] },
    ],
  },
}
const curves = {
  energyTrend: {
    xAxis: ['Mon', 'Tue', 'Wed'],
    series: [
      { name: 'Total energy consumption', data: [100, 200, 300] },
      { name: '5G energy consumption', data: [60, 120, 180] },
    ],
  },
  priceDischarge: { date: '2026-03-04', xAxis: ['00:00', '12:00'], price: [0.2, 0.9], discharge: [0, 30] },
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let routes: Record<string, () => Response>

beforeEach(() => {
  setupDom()
  routes = {
    '/api/energy-saving/dashboard/energy-summary': () => json(summary),
    '/api/energy-saving/dashboard/kpi': () => json(kpi),
    '/api/energy-saving/dashboard/energy-curves': () => json(curves),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const make = routes[String(url)]
      return make ? make() : new Response('{"detail":"not found"}', { status: 404 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const wrap = (node: React.ReactNode) => render(<LangProvider initial="en">{node}</LangProvider>)

describe('EnergySummaryPanel', () => {
  it('says it is loading before the answer arrives', async () => {
    const c = wrap(<EnergySummaryPanel />)
    expect(q('section', c).getAttribute('aria-label')).toBe('Overall energy statistics')
    expect(c.textContent).toContain('Loading…')
    await flush() // the answer settles in this test, not after it
  })

  it('shows the consumption, the metrics and the gain by RAT', async () => {
    const c = wrap(<EnergySummaryPanel />)
    await flush()
    expect(c.textContent).toContain('48250')
    expect(c.textContent).toContain('18.4%')
    expect(c.textContent).toContain('21,400')
    expect(c.textContent).toContain('kWh')
    expect(c.textContent).toContain('8245.67')
    expect(c.textContent).toContain('5G')
    expect(c.textContent).toContain('80.8%')
    expect(c.textContent).toContain('Total saving')
    // The trend of a metric is an arrow with its own label.
    expect(qa('[aria-label="down"]', c).length).toBe(2)
    expect(qa('[aria-label="up"]', c).length).toBe(1)
  })

  it('shows a failed load and loads again when the retry is pressed', async () => {
    routes['/api/energy-saving/dashboard/energy-summary'] = () => new Response('{}', { status: 500 })
    const c = wrap(<EnergySummaryPanel />)
    await flush()
    expect(q('section', c).textContent).toContain('Request failed (500)')
    routes['/api/energy-saving/dashboard/energy-summary'] = () => json(summary)
    await click(button('Retry', c))
    await flush()
    expect(q('section', c).textContent).toContain('48250')
  })
})

describe('KpiPanel', () => {
  it('shows how many suggestions were run of how many, and the trend chart', async () => {
    const c = wrap(<KpiPanel />)
    await flush()
    expect(q('section', c).getAttribute('aria-label')).toBe('Key performance indicators')
    expect(c.textContent).toContain('Suggestion')
    expect(c.textContent).toContain('120')
    expect(c.textContent).toContain('/150') // executed of total
    expect(c.textContent).toContain('Difference')
    expect(q('svg[role="img"]', c).getAttribute('aria-label')).toBe('Suggestion, execution and difference counts per day')
    expect(c.textContent).toContain('Wed') // the last label of the trend
  })

  it('shows a failed load', async () => {
    routes['/api/energy-saving/dashboard/kpi'] = () => new Response('{"detail":"kpi down"}', { status: 503 })
    const c = wrap(<KpiPanel />)
    await flush()
    expect(q('section', c).textContent).toContain('kpi down')
  })
})

describe('EnergyCurvesPanel', () => {
  it('shows the energy trend and the price against the discharge of one day', async () => {
    const c = wrap(<EnergyCurvesPanel />)
    await flush()
    expect(q('section', c).getAttribute('aria-label')).toBe('Site energy curves')
    expect(c.textContent).toContain('Last 7 days')
    expect(c.textContent).toContain('2026-03-04')
    expect(c.textContent).toContain('Electricity price (CNY), left axis')
    expect(c.textContent).toContain('Average discharge (kWh), right axis')
    const charts = qa('svg', c)
    expect(charts.length).toBe(2)
    expect(charts[1].getAttribute('aria-label')).toContain('average Li-ion discharge')
  })

  it('shows a failed load', async () => {
    routes['/api/energy-saving/dashboard/energy-curves'] = () => new Response('{"detail":"curves down"}', { status: 502 })
    const c = wrap(<EnergyCurvesPanel />)
    await flush()
    expect(q('section', c).textContent).toContain('curves down')
  })
})

describe('the right-hand drawings', () => {
  it('names the three tiers of the architecture and the five stages', () => {
    const c = wrap(
      <div>
        <ArchitecturePanel />
        <AutonomousSavingPanel />
      </div>,
    )
    const sections = qa('section', c)
    expect(sections[0].getAttribute('aria-label')).toBe('Ecosystem Innovation Under a Three-Tier Architecture')
    expect(sections[1].getAttribute('aria-label')).toContain('Intent-Driven End-to-End')
    for (const text of ['OSS', 'Energy-Saving Agent', 'Externals', 'Group System', 'MaaS Platform', 'Registry Center', 'Orchestration Center', 'Energy-Saving Rules', 'A2A-T', 'Wireless Network Agent', 'Tariff Management Platform']) {
      expect(sections[0].textContent).toContain(text)
    }
    for (const text of ['Data Perception', 'Value Decision', 'Orchestration Scheduling', 'Network Element Execution', 'Effect Evaluation', '< 1 week', '< 1 day']) {
      expect(sections[1].textContent).toContain(text)
    }
    expect(sections[1].textContent).toContain('Obtain dynamic time-of-use tariff')
    expect(sections[1].textContent).toContain('Global Strategy Formulation')
  })
})

describe('TopHeader', () => {
  it('shows the title, the date, the time and the weekday, and keeps the clock going', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 4, 9, 5, 30))
    const c = wrap(<TopHeader />)
    expect(c.textContent).toContain('Energy-Saving UC')
    expect(c.textContent).toContain('2026-03-04 09:05:30')
    expect(c.textContent).toContain('Wednesday')
    await tick(1000)
    expect(c.textContent).toContain('2026-03-04 09:05:31')
  })

  it('names the weekday in the language of the page', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 4, 9, 5, 30))
    const c = render(
      <LangProvider initial="zh">
        <TopHeader />
      </LangProvider>,
    )
    expect(c.textContent).toContain('星期三')
  })
})
