// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The central map when no picture of the city has been put in src/assets: the city is generated and the same on every load.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, qa, render, setupDom } from './dom'

// No city-map.jpg in the assets (or none used): the drawing is generated instead of the picture being shown.
vi.mock('../src/assets/city-map.jpg?url', () => ({ default: '' }))

beforeEach(() => setupDom())
afterEach(() => cleanup())

describe('CityMapBackground, generated city', () => {
  it('draws the same isometric city on every render', async () => {
    const { CityMapBackground } = await import('../src/components/dashboard/city-map')
    const first = render(<CityMapBackground />)
    const second = render(<CityMapBackground />)
    const svg = first.querySelector('svg')
    expect(svg).toBeTruthy()
    expect(svg?.getAttribute('viewBox')).toBe('-520 -300 1040 640')
    // Every building face is in one of three paths, so thousands of faces stay three elements.
    const faces = qa('path', first).map((p) => p.getAttribute('d') ?? '')
    expect(faces.length).toBe(4) // roads plus the left, right and top faces
    expect(faces.join('')).toEqual(qa('path', second).map((p) => p.getAttribute('d')).join(''))
    expect(faces[0]).toContain('M') // the roads
    expect(faces[1].length).toBeGreaterThan(1000) // a dense city, not a token drawing
  })

  it('draws the ring road, the avenues and the river as one scene with site lights', async () => {
    const { CityMapBackground } = await import('../src/components/dashboard/city-map')
    const c = render(<CityMapBackground />)
    expect(qa('ellipse', c).length).toBe(4) // the two ring roads and the two edges of the quiet middle
    expect(c.querySelector('img')).toBeNull() // nothing to photograph: the drawing is used
    expect(qa('[class="site-glow"]', c).length).toBeGreaterThan(0) // the lit sites pulse
    expect(q('div', c).getAttribute('class')).toContain('pointer-events-none') // background only, never in the way
  })
})

function q(sel: string, from: ParentNode) {
  const el = from.querySelector(sel)
  if (!el) throw new Error(`no element matching ${sel}`)
  return el
}
