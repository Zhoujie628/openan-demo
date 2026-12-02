// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The plain-SVG charts: they draw once their box has a size, and the hover shows the value of the point under the pointer.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DONUT, Donut, DualAxisChart, Legend, LineChart, PALETTE, PriceBars } from '../src/components/dashboard/charts'
import type { Stage } from '../src/lib/api'
import { LangProvider } from '../src/lib/i18n'
import { cleanup, pointerLeave, pointerMove, q, qa, render, setupDom } from './dom'

const wrap = (node: React.ReactNode) => render(<LangProvider initial="en">{node}</LangProvider>)

beforeEach(() => setupDom())
afterEach(() => cleanup())

const X = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00']
const SERIES = [
  { name: 'Total', data: [100, 200, 300, 400, 300, 200] },
  { name: '5G', data: [50, 100, 150, 200, 150, 100] },
]

describe('LineChart', () => {
  it('draws nothing until its box has a size, then the grid, the labels and one line per series', () => {
    const c = wrap(<LineChart xAxis={X} series={SERIES} yMax={500} yTicks={[0, 250, 500]} desc="Energy trend" every={2} />)
    const svg = q('svg', c)
    expect(svg.getAttribute('aria-label')).toBe('Energy trend')
    expect(svg.getAttribute('width')).toBe('480') // the measured box
    expect(qa('line', svg).length).toBe(3) // one grid line per tick
    expect(qa('text', svg).map((t) => t.textContent)).toEqual(expect.arrayContaining(['0', '250', '500', '00:00', '08:00', '16:00'])) // every second label
    expect(qa('path', svg).length).toBe(3) // the area of the first series and one line per series
    expect(qa('circle', svg).length).toBe(0) // nothing under the pointer yet
  })

  it('shows the value of every series at the point under the pointer', async () => {
    const c = wrap(<LineChart xAxis={X} series={SERIES} yMax={500} yTicks={[0, 500]} desc="Energy trend" />)
    const box = q('rect', c)
    await pointerMove(box, 240) // the middle of the box: the fourth of the six labels
    expect(c.querySelector('[class*="pointer-events-none"]')?.textContent).toBeTruthy()
    expect(qa('circle', c).length).toBe(2) // one dot per series
    expect(c.textContent).toContain('12:00')
    expect(c.textContent).toContain('400')
    expect(c.textContent).toContain('200')
    await pointerLeave(box)
    expect(qa('circle', c).length).toBe(0)
    expect(c.querySelector('[class*="pointer-events-none"]')).toBeNull() // the tooltip is gone
  })

  it('keeps the tooltip on the left when the pointer is on the right', async () => {
    const c = wrap(<LineChart xAxis={X} series={SERIES} yMax={500} yTicks={[0, 500]} desc="Energy trend" />)
    await pointerMove(q('rect', c), 470)
    expect(c.querySelector('[class*="pointer-events-none"]')?.getAttribute('style')).toContain('-100%')
  })
})

describe('DualAxisChart', () => {
  const props = {
    xAxis: X,
    price: [0.2, 0.4, 0.9, 0.6, 0.3, 0.1],
    discharge: [0, 10, 30, 20, 5, 0],
    desc: 'Price against discharge',
    leftTitle: 'Price (CNY)',
    rightTitle: 'Discharge (kWh)',
  }

  it('draws both axes, the titles and the two lines', () => {
    const c = wrap(<DualAxisChart {...props} />)
    const svg = q('svg', c)
    expect(svg.getAttribute('aria-label')).toBe('Price against discharge')
    expect(c.textContent).toContain('Price (CNY)')
    expect(c.textContent).toContain('Discharge (kWh)')
    expect(qa('text', svg).map((t) => t.textContent)).toEqual(expect.arrayContaining(['1.00', '0.00', '40', '0'])) // both scales
    expect(qa('path', svg).length).toBe(2)
  })

  it('shows the price and the discharge under the pointer', async () => {
    const c = wrap(<DualAxisChart {...props} />)
    await pointerMove(q('rect', c), 240)
    expect(qa('circle', c).length).toBe(2)
    expect(c.textContent).toContain('Price (CNY)')
    expect(c.textContent).toContain('Discharge (kWh)')
    expect(c.textContent).toContain('0.60') // the price at the fourth slot
    expect(c.textContent).toContain('20') // its discharge
    await pointerLeave(q('rect', c))
    expect(qa('circle', c).length).toBe(0)
  })

  it('draws without the axis titles when the page gives none', () => {
    const c = wrap(<DualAxisChart xAxis={X} price={props.price} discharge={props.discharge} desc="bare" />)
    expect(qa('text', q('svg', c)).map((t) => t.textContent)).not.toContain('Price (CNY)')
  })
})

describe('Legend', () => {
  it('names every series in its colour', () => {
    const c = wrap(<Legend items={[{ name: 'Total', color: PALETTE[0] }, { name: '5G', color: PALETTE[1] }]} />)
    expect(c.textContent).toContain('Total')
    expect(c.textContent).toContain('5G')
    expect(qa('i', c).length).toBe(2) // one colour dot per series
    expect(qa('i', c)[0].getAttribute('style')).toContain('background')
  })
})

describe('Donut', () => {
  it('draws one arc per mode in the ring colours and shows the middle', () => {
    const c = wrap(
      <Donut modes={[{ name: '5G', percent: 75 }, { name: '4G', percent: 25 }]} desc="gain by RAT">
        <span>8245.67</span>
      </Donut>,
    )
    const svg = q('svg', c)
    expect(svg.getAttribute('aria-label')).toBe('gain by RAT')
    const arcs = qa('circle', svg).filter((x) => x.getAttribute('stroke-dasharray'))
    expect(arcs.length).toBe(2)
    expect(arcs[0].getAttribute('stroke')).toBe(DONUT[0])
    expect(arcs[1].getAttribute('stroke')).toBe(DONUT[1])
    expect(c.textContent).toContain('8245.67')
  })

  it('still draws a ring when the modes add up to nothing', () => {
    const c = wrap(<Donut modes={[{ name: '5G', percent: 0 }]} desc="empty" />)
    expect(qa('circle', q('svg', c)).length).toBe(2) // the track and the empty arc
  })
})

describe('PriceBars', () => {
  it('draws one bar per slot in the colour of its stage', () => {
    const stages: Stage[] = ['LOW', 'FLAT', 'PEAK', 'PEAK']
    const c = wrap(<PriceBars prices={[0.2, 0.5, 0.9, 0.8]} stages={stages} desc="prices" />)
    const rects = qa('rect', c)
    expect(rects.length).toBe(4)
    expect(rects[0].getAttribute('fill')).toBe('#5fb2e6') // LOW
    expect(rects[1].getAttribute('fill')).toBe('#8fa0a8') // FLAT
    expect(rects[2].getAttribute('fill')).toBe('#ffb37a') // PEAK
    expect(Number(rects[2].getAttribute('height'))).toBeGreaterThan(Number(rects[0].getAttribute('height')))
  })

  it('does not divide by zero when every price is zero', () => {
    const c = wrap(<PriceBars prices={[0, 0]} stages={['FLAT', 'FLAT']} desc="flat" />)
    const rects = qa('rect', c)
    expect(rects.length).toBe(2)
    expect(rects.every((r) => Number(r.getAttribute('height')) === 2)).toBe(true) // the minimum bar height
  })
})
