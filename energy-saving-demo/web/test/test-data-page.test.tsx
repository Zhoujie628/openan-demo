// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The test data page: the dataset list, the editor with its live strategy preview, and the create, save, apply, copy,
// delete and restore actions — each with what the page shows when the server refuses.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TestDataPage } from '../src/pages/test-data'
import { LangProvider } from '../src/lib/i18n'
import { blur, button, cleanup, click, flush, keyDown, q, qa, render, setupDom, tick, type } from './dom'

const summary = (over: Record<string, unknown> = {}) => ({
  id: 1,
  name: 'Two peaks',
  description: 'morning and evening prices',
  profile: 'double-peak',
  chargeMin: 120,
  dischargeMin: 60,
  granularity: 1,
  startOffset: -1,
  builtIn: true,
  region: 'REGION-A',
  updatedAt: '2026-03-04T00:00:00Z',
  dayCount: 2,
  slotsPerDay: 4,
  ...over,
})
const dataset = (over: Record<string, unknown> = {}) => {
  const { dayCount, slotsPerDay, ...rest } = summary(over) as Record<string, unknown> & { dayCount: number; slotsPerDay: number }
  return { ...rest, days: [[0.2, 0.5, 0.9, 0.8], [0.3, 0.4, 0.7, 0.6]] }
}
const preview = (over: Record<string, unknown> = {}) => ({
  days: [
    { date: '2026-03-03', prices: [0.2, 0.5, 0.9, 0.8], stages: ['LOW', 'FLAT', 'PEAK', 'PEAK'] },
    { date: '2026-03-04', prices: [0.3, 0.4, 0.7, 0.6], stages: ['FLAT', 'FLAT', 'PEAK', 'FLAT'] },
  ],
  strategies: [
    { date: '2026-03-03', startTime: '00:00', endTime: '01:00', stage: 'LOW' },
    { date: '2026-03-03', startTime: '02:00', endTime: '04:00', stage: 'PEAK' },
  ],
  ...over,
})

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let list: ReturnType<typeof summary>[]
let one: ReturnType<typeof dataset>
let previews: unknown[]
let fetchCalls: { url: string; init?: RequestInit }[]
let overrides: Record<string, () => Response>

beforeEach(() => {
  setupDom()
  localStorage.setItem('lang', 'en')
  list = [summary(), summary({ id: 2, name: 'Flat day', builtIn: false, region: '', description: '' })]
  one = dataset()
  previews = [preview()]
  fetchCalls = []
  overrides = {}
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      fetchCalls.push({ url, init })
      const u = String(url)
      for (const [key, make] of Object.entries(overrides)) if (u.includes(key)) return make()
      if (u.endsWith('/api/test-data') && (init?.method ?? 'GET') === 'GET') return json(list)
      if (u.endsWith('/api/test-data') && init?.method === 'POST') return json({ id: 9 })
      if (u.endsWith('/preview')) return json(previews[previews.length - 1])
      if (u.endsWith('/apply')) return json({ success: true, batchId: 12, dates: ['2026-03-03', '2026-03-04'], count: 2 })
      if (u.endsWith('/duplicate')) return json({ id: 3 })
      if (u.endsWith('/reset')) return json({ ok: true })
      if (init?.method === 'DELETE') {
        list = list.filter((d) => !u.endsWith(`/api/test-data/${d.id}`)) // the deleted one leaves the list
        return json({ ok: true })
      }
      if (u.endsWith('/api/test-data/2')) return json(dataset({ id: 2, name: 'Flat day', region: '', description: '' }))
      return json(one)
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const page = () =>
  render(
    <LangProvider initial="en">
      <TestDataPage />
    </LangProvider>,
  )

/** Open the page with fake timers so the 250 ms debounce of the preview can be driven. */
const open = async () => {
  vi.useFakeTimers()
  const c = page()
  await flush()
  await tick(250)
  return c
}

const editorInputs = (c: HTMLElement) => qa('input, select', q('[aria-label="Dataset"]', c))
const priceInput = (c: HTMLElement, label = 'Price at 00:00') => q(`input[aria-label="${label}"]`, c)

describe('the dataset list', () => {
  it('lists the datasets with what they hold and which one is open', async () => {
    const c = await open()
    const items = qa('li [aria-current], li button', q('ul[aria-label="Datasets"]', c))
    expect(items.length).toBe(2)
    expect(q('ul[aria-label="Datasets"]', c).textContent).toContain('Two peaks')
    expect(q('ul[aria-label="Datasets"]', c).textContent).toContain('Flat day')
    expect(c.textContent).toContain('built-in') // only the first one is built in
    expect(c.textContent).toContain('Region: REGION-A')
    expect(c.textContent).toContain('2d × 4 · 120/60 min · 1 h')
    expect(q('ul[aria-label="Datasets"] button[aria-current="true"]', c)).toBeTruthy() // the first dataset is opened
  })

  it('says the list is empty when there is nothing yet', async () => {
    list = []
    const c = await open()
    expect(c.textContent).toContain('No datasets yet.')
    expect(c.textContent).toContain('Select or create a dataset.')
  })

  it('shows a failed list and loads it again from the retry button', async () => {
    overrides['/api/test-data'] = () => new Response('{"detail":"the database is down"}', { status: 500 })
    const c = await open()
    expect(q('[role="alert"]', c).textContent).toContain('the database is down')
    delete overrides['/api/test-data']
    await click(button('Retry', c))
    await flush()
    expect(c.textContent).toContain('Two peaks')
  })

  it('opens the dataset the user clicks', async () => {
    const c = await open()
    await click(qa('button', q('ul[aria-label="Datasets"]', c))[1])
    await flush()
    expect(q('[aria-label="Dataset"] input', c).value).toBe('Flat day')
  })

  it('shows a failed read of one dataset', async () => {
    one = null as never
    overrides['/api/test-data/1'] = () => new Response('{"detail":"dataset 1 is gone"}', { status: 404 })
    const c = await open()
    expect(c.textContent).toContain('dataset 1 is gone')
  })
})

describe('the editor and its preview', () => {
  it('shows the dataset values and the strategy the algorithm produces', async () => {
    const c = await open()
    const inputs = editorInputs(c)
    expect(inputs[0].value).toBe('Two peaks')
    expect(q('input[disabled]', c)).toBeTruthy() // the granularity cannot be edited here
    expect(c.textContent).toContain('Prices and strategy preview')
    expect(c.textContent).toContain('Strategy this dataset produces')
    expect(c.textContent).toContain('2026-03-03') // the strategy rows
    expect(c.textContent).toContain('02:00–04:00')
    expect(q('svg[role="img"]', c).getAttribute('aria-label')).toBe('Prices for 2026-03-03, coloured by stage')
    expect(c.textContent).toContain('LOW · charge')
    expect(c.textContent).toContain('PEAK · discharge')
  })

  it('sends the draft, unsaved, to the preview endpoint a moment after an edit', async () => {
    const c = await open()
    const sendAfterEdit = () => fetchCalls.filter((f) => f.url.endsWith('/preview'))
    const before = sendAfterEdit().length
    await type(q('[aria-label="Dataset"] input', c), 'Renamed')
    await flush()
    expect(sendAfterEdit().length).toBe(before) // not yet: the edit is still fresh
    await tick(250)
    expect(sendAfterEdit().length).toBe(before + 1)
    expect(JSON.parse(String(sendAfterEdit()[before].init?.body)).name).toBe('Renamed')
  })

  it('shows the days of the preview as tabs and switches between them', async () => {
    const c = await open()
    const tabs = qa('[role="tab"]', c)
    expect(tabs.length).toBe(2)
    expect(tabs[0].textContent).toBe('2026-03-03')
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    await click(tabs[1])
    await flush()
    expect(qa('[role="tab"]', c)[1].getAttribute('aria-selected')).toBe('true')
    expect(q('[role="group"][aria-label="Prices"]', c).textContent).toContain('00:00')
  })

  it('counts the stages of the day it shows', async () => {
    const c = await open()
    const counts = qa('[role="group"][aria-label="Prices"] ~ *, .mt-2.flex', c)
    expect(c.textContent).toContain('slots')
    expect(counts.length).toBeGreaterThan(0)
  })

  it('edits the name, the description, the region and the durations of the open dataset', async () => {
    const c = await open()
    const inputs = editorInputs(c)
    await type(inputs[0], 'Renamed')
    await type(inputs[1], 'a new description')
    await type(inputs[2], 'REGION-B')
    await type(inputs[3], '90') // charge minutes
    await type(inputs[4], '45') // discharge minutes
    await type(inputs[5], '3') // first day offset
    await tick(250)
    const last = fetchCalls.filter((f) => f.url.endsWith('/preview')).pop()
    expect(JSON.parse(String(last?.init?.body))).toMatchObject({
      name: 'Renamed',
      description: 'a new description',
      region: 'REGION-B',
      chargeMin: 90,
      dischargeMin: 45,
      startOffset: 3,
    })
    expect(c.textContent).toContain('unsaved changes')
  })

  it('marks the page as having unsaved changes and saves them', async () => {
    const c = await open()
    expect(c.textContent).not.toContain('unsaved changes')
    await type(q('[aria-label="Dataset"] input', c), 'Renamed')
    await flush()
    expect(c.textContent).toContain('unsaved changes')
    expect((button('Save', c) as HTMLButtonElement).disabled).toBe(false)
    await click(button('Save', c))
    await flush()
    expect(fetchCalls.some((f) => f.url.endsWith('/api/test-data/1') && f.init?.method === 'PUT')).toBe(true)
    expect(c.textContent).toContain('Saved')
    expect(c.textContent).not.toContain('unsaved changes')
  })

  it('refuses to save nothing and shows the message of a failed save', async () => {
    const c = await open()
    expect((button('Save', c) as HTMLButtonElement).disabled).toBe(true) // nothing changed
    await type(q('[aria-label="Dataset"] input', c), 'Renamed')
    await flush()
    overrides['/api/test-data/1'] = () => new Response('{"detail":"the name is taken"}', { status: 409 })
    await click(button('Save', c))
    await flush()
    expect(c.textContent).toContain('the name is taken')
    expect(c.textContent).toContain('unsaved changes') // still not saved
  })

  it('applies the dataset as the latest price batch, saving the draft first', async () => {
    const c = await open()
    await type(q('[aria-label="Dataset"] input', c), 'Renamed')
    await flush()
    await click(button('Apply as latest price batch', c))
    await flush()
    const put = fetchCalls.find((f) => f.url.endsWith('/api/test-data/1') && f.init?.method === 'PUT')
    const apply = fetchCalls.find((f) => f.url.endsWith('/apply'))
    expect(put).toBeTruthy()
    expect(apply?.init?.method).toBe('POST')
    expect(c.textContent).toContain('Applied as price batch 12')
    expect(c.textContent).toContain('2026-03-03, 2026-03-04')
    expect(c.textContent).toContain('Now open the dashboard and ask the agent for today')
    expect(button('Open dashboard', c).getAttribute('href')).toBe('#/')
  })

  it('does not apply what could not be saved', async () => {
    const c = await open()
    await type(q('[aria-label="Dataset"] input', c), 'Renamed')
    await flush()
    overrides['/api/test-data/1'] = () => new Response('{"detail":"cannot save"}', { status: 500 })
    await click(button('Apply as latest price batch', c))
    await flush()
    expect(fetchCalls.some((f) => f.url.endsWith('/apply'))).toBe(false)
    expect(c.textContent).toContain('cannot save')
  })

  it('shows a failed apply', async () => {
    const c = await open()
    overrides['/apply'] = () => new Response('{"detail":"no strategy could be made"}', { status: 422 })
    await click(button('Apply as latest price batch', c))
    await flush()
    expect(c.textContent).toContain('no strategy could be made')
  })

  it('copies the dataset and opens the copy', async () => {
    const c = await open()
    await click(button('Duplicate', c))
    await flush()
    expect(fetchCalls.some((f) => f.url.endsWith('/duplicate'))).toBe(true)
    expect(fetchCalls.some((f) => f.url.endsWith('/api/test-data/3'))).toBe(true) // the copy is opened
  })

  it('shows a failed copy', async () => {
    const c = await open()
    overrides['/duplicate'] = () => new Response('{"detail":"too many datasets"}', { status: 429 })
    await click(button('Duplicate', c))
    await flush()
    expect(c.textContent).toContain('too many datasets')
  })
})

describe('editing a price', () => {
  it('writes the price the user leaves in the cell and updates the preview', async () => {
    const c = await open()
    const cell = priceInput(c)
    await type(cell, '0.99')
    await blur(cell)
    await flush()
    expect(c.textContent).toContain('unsaved changes')
    await tick(250)
    const last = fetchCalls.filter((f) => f.url.endsWith('/preview')).pop()
    expect(JSON.parse(String(last?.init?.body)).days[0][0]).toBe(0.99)
  })

  it('puts the price back when the value is not a price', async () => {
    const c = await open()
    const cell = priceInput(c)
    await type(cell, '-3')
    await blur(cell)
    await flush()
    expect(cell.value).toBe('0.2') // the old price stays
    expect(c.textContent).not.toContain('unsaved changes')
  })

  it('leaves the field on Enter', async () => {
    const c = await open()
    const cell = priceInput(c)
    await type(cell, '0.77')
    cell.focus()
    expect(document.activeElement).toBe(cell)
    await keyDown(cell, 'Enter')
    await flush()
    expect(cell.value).toBe('0.77')
    expect(document.activeElement).not.toBe(cell) // Enter blurs the cell, which is what stores the price
  })
})

describe('deleting and restoring', () => {
  it('deletes the open dataset after the second click and opens another one', async () => {
    const c = await open()
    const del = button('Delete', c)
    await click(del)
    expect(del.textContent).toContain('Click again to delete')
    await click(del)
    await flush()
    expect(fetchCalls.some((f) => f.url.endsWith('/api/test-data/1') && f.init?.method === 'DELETE')).toBe(true)
    const list = q('ul[aria-label="Datasets"]', c)
    expect(list.textContent).not.toContain('Two peaks')
    expect(q('button[aria-current="true"]', list).textContent).toContain('Flat day') // the next one is opened
  })

  it('shows a failed delete', async () => {
    const c = await open()
    overrides['/api/test-data/1'] = () => new Response('{"detail":"the dataset is in use"}', { status: 409 })
    await click(button('Delete', c))
    await click(button('Click again to delete', c))
    await flush()
    expect(c.textContent).toContain('the dataset is in use')
  })

  it('restores the built-in datasets after the second click', async () => {
    const c = await open()
    const restore = button('Restore built-in', c)
    await click(restore)
    expect(restore.textContent).toContain('Delete all and restore?')
    await click(restore)
    await flush()
    expect(fetchCalls.some((f) => f.url.endsWith('/reset'))).toBe(true)
  })
})

describe('creating a dataset', () => {
  const createPanel = (c: HTMLElement) => q('[aria-label="Create a dataset"]', c)
  const createInputs = (c: HTMLElement) => qa('input, select', createPanel(c))

  it('explains the price shape the user picks', async () => {
    const c = await open()
    expect(createPanel(c).textContent).toContain('Morning and evening peaks: exercises the two-discharge plan') // the default shape
    const shape = createInputs(c)[3] as HTMLSelectElement
    expect(shape.value).toBe('double-peak')
    await type(shape, 'doc-example')
    await flush()
    expect(createPanel(c).textContent).toContain('The 24 hourly prices from the design doc worked example')
    await type(shape, 'flat')
    await flush()
    expect(createPanel(c).textContent).toContain('One price all day: no strategy should be produced')
  })

  it('creates the dataset and opens it', async () => {
    const c = await open()
    const inputs = createInputs(c)
    await type(inputs[0], '  New one  ') // the name is trimmed
    await type(inputs[1], 'REGION-B')
    await type(inputs[2], 'a description')
    await click(button('Create', createPanel(c)))
    await flush()
    const post = fetchCalls.find((f) => f.url.endsWith('/api/test-data') && f.init?.method === 'POST')
    const body = JSON.parse(String(post?.init?.body))
    expect(body.name).toBe('New one')
    expect(body.region).toBe('REGION-B')
    expect(body.description).toBe('a description')
    expect(body.profile).toBe('double-peak')
    expect(body.days).toBe(2)
    expect(body.seed).toBe(1)
    expect((createInputs(c)[0] as HTMLInputElement).value).toBe('') // the form is ready for the next one
    expect(fetchCalls.some((f) => f.url.endsWith('/api/test-data/9'))).toBe(true) // the new dataset is opened
  })

  it('shows a failed creation and keeps what was typed', async () => {
    const c = await open()
    overrides['/api/test-data'] = (init?: RequestInit) => new Response('{"detail":"the name is taken"}', { status: 409 })
    const inputs = createInputs(c)
    await type(inputs[0], 'Same')
    await click(button('Create', createPanel(c)))
    await flush()
    expect(createPanel(c).textContent).toContain('the name is taken')
    expect((createInputs(c)[0] as HTMLInputElement).value).toBe('Same')
  })

  it('takes the numbers of the other fields', async () => {
    const c = await open()
    const inputs = createInputs(c)
    await type(inputs[4], '3') // days
    await type(inputs[5], '1') // granularity
    await type(inputs[6], '300') // charge minutes
    await type(inputs[7], '150') // discharge minutes
    await type(inputs[8], '2') // first day offset
    await type(inputs[9], '42') // seed
    await type(inputs[0], 'Numbers')
    await click(button('Create', createPanel(c)))
    await flush()
    const post = fetchCalls.find((f) => f.url.endsWith('/api/test-data') && f.init?.method === 'POST')
    const body = JSON.parse(String(post?.init?.body))
    expect(body).toMatchObject({ days: 3, granularity: 1, chargeMin: 300, dischargeMin: 150, startOffset: 2, seed: 42 })
  })
})
