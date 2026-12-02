// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// What the dashboard asks the server for, and how a failed answer becomes an Error the panels can show.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, isoDay, userId } from '../src/lib/api'

const ok = (body: unknown = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

let fetchMock: ReturnType<typeof vi.fn>

const lastCall = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, RequestInit | undefined]

beforeEach(() => {
  localStorage.clear()
  fetchMock = vi.fn(async () => ok())
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('dashboard data', () => {
  it('reads the three dashboard panels from their endpoints', async () => {
    await api.energySummary()
    expect(lastCall()[0]).toBe('/api/energy-saving/dashboard/energy-summary')
    await api.kpi()
    expect(lastCall()[0]).toBe('/api/energy-saving/dashboard/kpi')
    await api.energyCurves()
    expect(lastCall()[0]).toBe('/api/energy-saving/dashboard/energy-curves')
    expect(lastCall()[1]?.method).toBeUndefined() // a plain GET
  })

  it('returns the server body as it is', async () => {
    fetchMock.mockResolvedValueOnce(ok({ currentConsumption: 1234, metrics: [] }))
    await expect(api.energySummary()).resolves.toEqual({ currentConsumption: 1234, metrics: [] })
    fetchMock.mockResolvedValueOnce(ok([{ name: 'REGION-A', sites: 3 }]))
    await expect(api.regions()).resolves.toEqual([{ name: 'REGION-A', sites: 3 }])
  })

  it('posts the intent sentence as JSON', async () => {
    await api.submitTask('create a task')
    const [url, init] = lastCall()
    expect(url).toBe('/api/energy-saving/task/submit')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(String(init?.body))).toEqual({ userInput: 'create a task' })
  })

  it('puts the region and task id in the effect query, encoded', async () => {
    await api.effect('REGION A', 'task/1')
    expect(lastCall()[0]).toBe('/api/energy-saving/effect?region=REGION%20A&taskId=task%2F1')
  })

  it('encodes the id of the task it reads or decides on', async () => {
    await api.task('a b')
    expect(lastCall()[0]).toBe('/api/energy-saving/tasks/a%20b')
    await api.decide('a/b', true)
    expect(lastCall()[0]).toBe('/api/energy-saving/tasks/a%2Fb/decision')
    expect(lastCall()[1]?.method).toBe('POST')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ accept: true })
  })

  it('sends the chat today, so "today" means the browser day', async () => {
    await api.chat('prices today')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ message: 'prices today', today: isoDay() })
    await api.queryDay('2026-03-04')
    expect(lastCall()[0]).toBe('/api/energy-saving/query?day=2026-03-04')
  })
})

describe('test datasets', () => {
  it('lists, reads, creates, updates, copies and deletes datasets', async () => {
    await api.profiles()
    expect(lastCall()[0]).toBe('/api/test-data/profiles')
    await api.datasets()
    expect(lastCall()[0]).toBe('/api/test-data')
    await api.dataset(7)
    expect(lastCall()[0]).toBe('/api/test-data/7')

    await api.createDataset({ name: 'A' } as never)
    expect(lastCall()[0]).toBe('/api/test-data')
    expect(lastCall()[1]?.method).toBe('POST')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ name: 'A' })

    await api.updateDataset(7, { name: 'B' })
    expect(lastCall()[0]).toBe('/api/test-data/7')
    expect(lastCall()[1]?.method).toBe('PUT')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ name: 'B' })

    await api.duplicateDataset(7)
    expect(lastCall()[0]).toBe('/api/test-data/7/duplicate')
    expect(lastCall()[1]?.method).toBe('POST')
    expect(lastCall()[1]?.headers).toEqual({}) // no body, so no JSON content type

    await api.deleteDataset(7)
    expect(lastCall()[0]).toBe('/api/test-data/7')
    expect(lastCall()[1]?.method).toBe('DELETE')
  })

  it('restores the built-in datasets', async () => {
    await api.resetDatasets()
    expect(lastCall()[0]).toBe('/api/test-data/reset')
    expect(lastCall()[1]?.method).toBe('POST')
  })

  it('previews the unsaved draft for today and applies a dataset as the latest batch', async () => {
    await api.previewDataset(3, { days: [[1]], chargeMin: 60, dischargeMin: 30, startOffset: 0 })
    expect(lastCall()[0]).toBe('/api/test-data/3/preview')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ days: [[1]], chargeMin: 60, dischargeMin: 30, startOffset: 0, baseDate: isoDay() })
    await api.applyDataset(3)
    expect(lastCall()[0]).toBe('/api/test-data/3/apply')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ baseDate: isoDay() })
  })

  it('reads the design doc example from the algorithm endpoint', async () => {
    await api.algorithmExample()
    expect(lastCall()[0]).toBe('/api/algorithm/example')
  })
})

describe('feedback', () => {
  it('sends the browser id, so the server knows which feedback is mine', async () => {
    localStorage.setItem('uid', 'ABCDEFGHIJKLMNOP')
    await api.myFeedback()
    expect(lastCall()[0]).toBe('/api/feedback/mine')
    expect((lastCall()[1]?.headers as Record<string, string>)['x-user-id']).toBe('ABCDEFGHIJKLMNOP')
  })

  it('creates, edits and deletes my feedback', async () => {
    await api.sendFeedback({ name: 'n', category: 'idea', rating: 5, message: 'm' })
    expect(lastCall()[0]).toBe('/api/feedback')
    expect(lastCall()[1]?.method).toBe('POST')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ name: 'n', category: 'idea', rating: 5, message: 'm' })
    await api.editFeedback(4, { message: 'm2' })
    expect(lastCall()[0]).toBe('/api/feedback/4')
    expect(lastCall()[1]?.method).toBe('PUT')
    await api.deleteFeedback(4)
    expect(lastCall()[0]).toBe('/api/feedback/4')
    expect(lastCall()[1]?.method).toBe('DELETE')
  })

  it('uploads an image as a form field and removes one', async () => {
    await api.addImage(4, new Blob(['x']))
    const [url, init] = lastCall()
    expect(url).toBe('/api/feedback/4/images')
    expect(init?.method).toBe('POST')
    expect((init?.body as FormData).get('file')).toBeTruthy()
    await api.removeImage(4, 'img-1')
    expect(lastCall()[0]).toBe('/api/feedback/4/images/img-1')
    expect(lastCall()[1]?.method).toBe('DELETE')
  })

  it('sends the admin key on the admin calls and encodes the filters', async () => {
    await api.adminFeedback('secret', 'new', 'a b')
    expect(lastCall()[0]).toBe('/api/admin/feedback?status=new&q=a%20b')
    expect((lastCall()[1]?.headers as Record<string, string>)['x-admin-key']).toBe('secret')
    await api.adminUpdate('secret', 5, { status: 'resolved' })
    expect(lastCall()[0]).toBe('/api/admin/feedback/5')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ status: 'resolved' })
    await api.adminDelete('secret', 5)
    expect(lastCall()[0]).toBe('/api/admin/feedback/5')
    expect(lastCall()[1]?.method).toBe('DELETE')
  })

  it('reads, saves and tests the model settings with the admin key', async () => {
    await api.llmGet('secret')
    expect(lastCall()[0]).toBe('/api/admin/llm')
    await api.llmSave('secret', { provider: 'p', baseUrl: 'u', model: 'm', enabled: true, apiKey: 'k' })
    expect(lastCall()[1]?.method).toBe('PUT')
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ provider: 'p', baseUrl: 'u', model: 'm', enabled: true, apiKey: 'k' })
    await api.llmTest('secret')
    expect(lastCall()[0]).toBe('/api/admin/llm/test')
    expect(lastCall()[1]?.method).toBe('POST')
  })
})

describe('failed answers', () => {
  it('shows the message the server sent for a refused request', async () => {
    fetchMock.mockResolvedValueOnce(fail(400, { detail: 'name is taken' }))
    await expect(api.createDataset({ name: 'A' } as never)).rejects.toThrow('name is taken')
  })

  it('turns an object detail into JSON and falls back to the status', async () => {
    fetchMock.mockResolvedValueOnce(fail(422, { detail: [{ loc: 'name' }] }))
    await expect(api.datasets()).rejects.toThrow('[{"loc":"name"}]')
    fetchMock.mockResolvedValueOnce(fail(503, {}))
    await expect(api.datasets()).rejects.toThrow('Request failed (503)')
  })

  it('does not fail on an answer that is not JSON', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 500 }))
    await expect(api.datasets()).rejects.toThrow('Request failed (500)')
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200 }))
    await expect(api.datasets()).resolves.toEqual({})
  })
})

describe('the browser id', () => {
  it('is made once and kept in localStorage', () => {
    const made = userId()
    expect(made).toMatch(/^[A-Za-z0-9_-]{16,64}$/)
    expect(localStorage.getItem('uid')).toBe(made)
    expect(userId()).toBe(made)
  })

  it('replaces a stored value that is not a valid id', () => {
    localStorage.setItem('uid', 'bad value!')
    const made = userId()
    expect(made).not.toBe('bad value!')
    expect(localStorage.getItem('uid')).toBe(made)
  })

  it('stays the same for the visit when the browser blocks storage', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    localStorage.setItem = () => {
      throw new Error('blocked')
    }
    const first = userId()
    const second = userId()
    expect(first).toMatch(/^[A-Za-z0-9_-]{16,64}$/)
    expect(second).toBe(first)
    getItem.mockRestore()
  })
})

describe('isoDay', () => {
  it('gives the local day, today and yesterday', () => {
    expect(isoDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const today = new Date()
    const y = new Date()
    y.setDate(y.getDate() - 1)
    const pad = (n: number) => String(n).padStart(2, '0')
    expect(isoDay(-1)).toBe(`${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`)
    expect(isoDay(2)).not.toBe(isoDay())
    expect(today.getFullYear()).toBeGreaterThan(2000)
  })
})
