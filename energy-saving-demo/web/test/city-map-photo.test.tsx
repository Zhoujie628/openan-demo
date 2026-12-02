// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The central map when a picture of the city has been put in src/assets: the picture replaces the generated city.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CityMapBackground } from '../src/components/dashboard/city-map'
import { cleanup, render, setupDom } from './dom'

beforeEach(() => setupDom())
afterEach(() => cleanup())

describe('CityMapBackground, city picture', () => {
  it('shows the picture instead of drawing a city', () => {
    const c = render(<CityMapBackground />)
    const img = c.querySelector('img')
    expect(img).toBeTruthy()
    expect(img?.getAttribute('src')).toContain('city-map')
    expect(img?.getAttribute('alt')).toBe('') // decoration, not content
    expect(c.querySelector('svg')).toBeNull() // the generated city is not built at all
  })
})
