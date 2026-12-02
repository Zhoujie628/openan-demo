// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The task dispatch dialog (design doc 2.3): the sentences the buttons put in the box, what each kind of answer from the
// server looks like (task, unknown, price/plan tables), the follow-up of a task until it is final, the proposal the user
// accepts or rejects, and the effect report that counts up in the pop-up.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentDialog } from '../src/components/dashboard/agent-dialog'
import { EffectReport } from '../src/components/dashboard/effect-report'
import { LangProvider } from '../src/lib/i18n'
import { cleanup, click, flush, keyDown, q, qa, render, setupDom, tick, type } from './dom'

const task = {
  taskId: 'task-1',
  region: 'REGION-A',
  state: 'working',
  progress: 40,
  final: false,
  createdAt: '2026-03-04T00:00:00Z',
}
const proposal = {
  type: 'negotiation',
  savingTarget: { from: 15, to: 10, unit: '%' },
  speedGuarantee: { from: 50, to: 30, unit: 'Mbps' },
  risk: 'HIGH',
  summary: 'The saving target and the speed guarantee cannot both be met.',
}
const effect = {
  region: 'REGION-A',
  energySavingGain: 15,
  energySavingGainTarget: 20,
  actualEnergySavingPercent: 12.5,
  savedEnergyKwh: 1200,
  totalSavingIncome: 860,
  totalSavingIncomePercent: 30,
  currentRateTarget: 50,
  actualRate: 48,
  targetAdjustmentSuggestion: 'none',
}
const dayQuery = {
  day: '2026-03-04',
  batchId: 7,
  prices: [
    { date: '2026-03-04', timeSlot: '00:00-01:00', price: 0.25 },
    { date: '2026-03-04', timeSlot: '01:00-02:00', price: 0.85 },
  ],
  plan: [
    { date: '2026-03-04', startTime: '00:00', endTime: '01:00', stage: 'LOW' },
    { date: '2026-03-04', startTime: '01:00', endTime: '02:00', stage: 'PEAK' },
    { date: '2026-03-04', startTime: '02:00', endTime: '03:00', stage: 'FLAT' },
  ],
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let chatReply: unknown
let chatCalls: string[]
let holdChat = false
let held: (r: Response) => void = () => {}
let taskReply: () => Response
let decideReply: (accept: boolean) => Response
let effectReply: () => Response
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  setupDom()
  localStorage.setItem('lang', 'en')
  chatCalls = []
  chatReply = { engine: 'rules', actions: [] }
  taskReply = () => json(task)
  decideReply = () => json({ ...task, state: 'completed', progress: 100, final: true })
  effectReply = () => json(effect)
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url)
    if (u === '/api/energy-saving/chat') {
      chatCalls.push(JSON.parse(String(init?.body)).message)
      if (holdChat) {
        holdChat = false // only the next answer is held back
        return new Promise<Response>((res) => {
          held = res
        })
      }
      return json(chatReply)
    }
    if (u.includes('/decision')) return decideReply(JSON.parse(String(init?.body)).accept)
    if (u.includes('/api/energy-saving/effect')) return effectReply()
    if (u.includes('/api/energy-saving/tasks/')) return taskReply()
    return new Response('{}', { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const wrap = (lang: 'en' | 'zh' = 'en') =>
  render(
    <LangProvider initial={lang}>
      <AgentDialog />
    </LangProvider>,
  )

const box = (c: HTMLElement) => q('textarea', c)
const send = (c: HTMLElement) => q('button[aria-label="Send"]', c)

describe('the empty dialog', () => {
  it('greets, lists what the agent can do and keeps the send button off until something is typed', async () => {
    const c = wrap()
    expect(c.textContent).toContain('Hello! I am the energy-saving agent')
    expect(c.textContent).toContain('I can help you with:')
    expect(c.textContent).toContain('Create energy-saving task')
    expect(c.textContent).toContain('Query electricity price information')
    expect(c.textContent).toContain('Li-ion battery charge/discharge slot plan')
    expect((send(c) as HTMLButtonElement).disabled).toBe(true)
    await type(box(c), 'a task')
    expect((send(c) as HTMLButtonElement).disabled).toBe(false)
  })

  it('puts the default sentence in the box when the task button is used, and never sends it by itself', async () => {
    const c = wrap()
    await click(qa('button', q('[role="log"]', c))[0])
    expect(box(c).value).toContain('Create an energy-saving task in region REGION-A')
    expect(chatCalls).toEqual([]) // a button only fills the box
  })

  it('puts the Chinese default sentence in the box when the page is Chinese', async () => {
    const c = wrap('zh')
    await click(q('[role="log"] button', c))
    expect(box(c).value).toContain('创建节能任务，区域 REGION-A')
  })

  it('puts the price and the plan sentences in the box', async () => {
    const c = wrap()
    const buttons = qa('button', q('[role="log"]', c))
    await click(buttons[1])
    expect(box(c).value).toBe("Query today's dynamic electricity price")
    await click(buttons[2])
    expect(box(c).value).toBe("Query today's Li-ion battery charge/discharge slots")
  })
})

describe('a task started from the box', () => {
  it('shows the sentence at once, sends it, then the task status and its id', async () => {
    chatReply = {
      engine: 'llm',
      actions: [
        {
          kind: 'task',
          intent: 'submit-task',
          success: true,
          taskId: 'task-1',
          params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 },
          message: 'sent',
        },
      ],
    }
    const c = wrap()
    await type(box(c), '  create a task in REGION-A  ')
    await click(send(c))
    expect(chatCalls).toEqual(['create a task in REGION-A']) // trimmed
    expect(box(c).value).toBe('') // what was sent leaves the box
    await flush()
    expect(c.textContent).toContain('Energy-saving intent dispatched')
    expect(c.textContent).toContain('task-1')
    expect(c.textContent).toContain('REGION-A region energy-saving status')
    expect(c.textContent).toContain('Sent') // the server has not read the task yet
    expect(c.textContent).toContain('0%')
    expect(c.textContent).toContain('Understood by the AI model')
    expect(q('[role="progressbar"]', c).getAttribute('aria-valuenow')).toBe('0')
    expect(c.textContent).toContain('Recommended questions')
  })

  it('does not send an empty box and does not send twice at the same time', async () => {
    const c = wrap()
    await click(send(c)) // nothing typed
    expect(chatCalls).toEqual([])
    holdChat = true // the first answer is still on its way
    chatReply = { engine: 'rules', actions: [] }
    await type(box(c), 'first')
    await click(send(c))
    await type(box(c), 'second')
    await click(send(c))
    expect(chatCalls).toEqual(['first']) // one request at a time
    held(json(chatReply))
    await flush()
    expect(chatCalls).toEqual(['first'])
    expect(c.textContent).not.toContain('Understanding your request…') // the placeholder is replaced by the answer
  })

  it('sends with the Enter key, but not with Shift+Enter nor while an input method composes', async () => {
    chatReply = { engine: 'rules', actions: [] }
    const c = wrap()
    await type(box(c), 'with enter')
    await keyDown(box(c), 'Enter', { shiftKey: true })
    expect(chatCalls).toEqual([])
    await keyDown(box(c), 'Enter')
    expect(chatCalls).toEqual(['with enter'])
    await type(box(c), 'composing')
    await keyDown(box(c), 'Enter', { isComposing: true })
    expect(chatCalls).toEqual(['with enter'])
  })

  it('shows the message of the server when the text asks for something else', async () => {
    chatReply = { engine: 'rules', actions: [{ kind: 'unknown', intent: 'unknown', message: 'not understood' }] }
    const c = wrap()
    await type(box(c), 'hello')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('Sorry, I can create an energy-saving task, query electricity prices, or query the charge/discharge plan.')
    expect(c.textContent).toContain('Understood by the rules')
  })

  it('shows a failed dispatch with the message of the server', async () => {
    chatReply = {
      engine: 'rules',
      actions: [
        { kind: 'task', intent: 'submit-task', success: false, params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 }, message: 'the network agent is down' },
      ],
    }
    const c = wrap()
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
    expect(q('[role="alert"]', c).textContent).toContain('Dispatch failed:')
    expect(q('[role="alert"]', c).textContent).toContain('the network agent is down')
    expect(c.textContent).not.toContain('Energy-saving intent dispatched')
  })

  it('asks for the region when the sentence names none, and lists the regions the server knows', async () => {
    chatReply = {
      engine: 'rules',
      actions: [
        {
          kind: 'task',
          intent: 'submit-task',
          success: false,
          params: { region: '', rateMbps: [], reserveBackupRatio: 50 },
          message: 'Which region? Known regions: REGION-A, REGION-B.',
        },
      ],
    }
    const c = wrap()
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('Which region is the task for?')
    expect(c.textContent).toContain('Known regions:')
    expect(c.textContent).toContain('REGION-A, REGION-B')
  })

  it('fills the box from a recommended question', async () => {
    chatReply = {
      engine: 'rules',
      actions: [
        { kind: 'task', intent: 'submit-task', success: true, taskId: 'task-1', params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 }, message: 'sent' },
      ],
    }
    const c = wrap()
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
    const question = qa('button', c).find((b) => b.textContent?.includes("Query today's dynamic electricity price and Li-ion"))
    await click(question!)
    expect(box(c).value).toBe("Query today's dynamic electricity price and Li-ion battery charge/discharge slot plan")
  })
})

describe('the tables of a day query', () => {
  const reply = (intent: string, data = dayQuery) => ({ engine: 'rules', actions: [{ kind: 'query', intent, ...data }] })

  it('shows the price table and the plan table of the day', async () => {
    chatReply = reply('query-both')
    const c = wrap()
    await type(box(c), 'prices and plan for today')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('Dynamic electricity price · 2026-03-04')
    expect(c.textContent).toContain('00:00-01:00')
    expect(c.textContent).toContain('0.25')
    expect(c.textContent).toContain('Charge/discharge plan · 2026-03-04')
    expect(c.textContent).toContain('LOW · charge')
    expect(c.textContent).toContain('PEAK · discharge')
    expect(qa('table', c).length).toBe(2)
  })

  it('shows only the price table when only the price was asked for', async () => {
    chatReply = reply('query-price')
    const c = wrap()
    await type(box(c), 'prices')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('Dynamic electricity price')
    expect(c.textContent).not.toContain('Charge/discharge plan')
  })

  it('shows only the plan table when only the plan was asked for', async () => {
    chatReply = reply('query-plan')
    const c = wrap()
    await type(box(c), 'plan')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('Charge/discharge plan')
    expect(c.textContent).not.toContain('Dynamic electricity price')
  })

  it('says so when the day has no prices and no plan yet', async () => {
    chatReply = reply('query-both', { ...dayQuery, prices: [], plan: [] })
    const c = wrap()
    await type(box(c), 'prices')
    await click(send(c))
    await flush()
    expect(c.textContent).toContain('No price data for 2026-03-04. Apply a dataset on the Test data page.')
    expect(c.textContent).toContain('No charge/discharge plan for 2026-03-04.')
    expect(qa('table', c).length).toBe(0)
  })

  it('shows a failed chat request as an error in the dialog', async () => {
    fetchMock.mockImplementationOnce(async () => new Response('{"detail":"the chat endpoint is down"}', { status: 500 }))
    const c = wrap()
    await type(box(c), 'anything')
    await click(send(c))
    await flush()
    expect(q('[role="log"]', c).textContent).toContain('the chat endpoint is down')
  })
})

describe('following a task', () => {
  const start = async (c: HTMLElement) => {
    chatReply = {
      engine: 'rules',
      actions: [
        { kind: 'task', intent: 'submit-task', success: true, taskId: 'task-1', params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 }, message: 'sent' },
      ],
    }
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
  }

  it('asks the server every second until the task is final', async () => {
    vi.useFakeTimers()
    const states = [
      { ...task, state: 'sent', progress: 0 },
      { ...task, state: 'working', progress: 50 },
      { ...task, state: 'completed', progress: 100, final: true },
    ]
    let n = 0
    taskReply = () => json(states[Math.min(n++, states.length - 1)])
    const c = wrap()
    await start(c)
    await tick(1000)
    expect(c.textContent).toContain('Sent')
    await tick(1000)
    expect(c.textContent).toContain('In progress')
    expect(c.textContent).toContain('50%')
    await tick(1000)
    expect(c.textContent).toContain('Execution complete') // the last state is final: polling stops
    const asked = n
    await tick(5000)
    expect(n).toBe(asked)
  })

  it('gives up after five failed reads and says the contact was lost', async () => {
    vi.useFakeTimers()
    taskReply = () => new Response('{"detail":"no"}', { status: 500 })
    const c = wrap()
    await start(c)
    await tick(1000)
    await tick(1000)
    await tick(1000)
    await tick(1000)
    expect(c.textContent).not.toContain('Lost contact')
    await tick(1000)
    expect(c.textContent).toContain('Lost contact with the server')
    expect(c.textContent).toContain('Failed') // the task is shown as failed
  })

  it('shows the failed task with its error', async () => {
    vi.useFakeTimers()
    taskReply = () => json({ ...task, state: 'failed', progress: 30, final: true, error: 'the element refused the change' })
    const c = wrap()
    await start(c)
    await tick(1000)
    expect(c.textContent).toContain('Failed')
    expect(c.textContent).toContain('the element refused the change')
  })

  it('sends the same sentence again from the retry button of a failed task', async () => {
    vi.useFakeTimers()
    taskReply = () => json({ ...task, state: 'timed_out', progress: 30, final: true, error: 'no answer from the element' })
    const c = wrap()
    await start(c)
    await tick(1000)
    expect(c.textContent).toContain('Timed out')
    await click(qa('button', c).find((b) => b.textContent?.includes('Retry'))!)
    expect(chatCalls).toEqual(['create a task', 'create a task'])
  })

  it('stops asking when the dialog is closed', async () => {
    vi.useFakeTimers()
    let reads = 0
    taskReply = () => {
      reads++
      return json(task)
    }
    const c = wrap()
    await start(c)
    await tick(1000)
    cleanup()
    const before = reads
    await tick(3000)
    expect(reads).toBe(before)
  })
})

describe('a proposal from the network agent', () => {
  const start = async (c: HTMLElement) => {
    vi.useFakeTimers()
    chatReply = {
      engine: 'rules',
      actions: [
        { kind: 'task', intent: 'submit-task', success: true, taskId: 'task-1', params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 }, message: 'sent' },
      ],
    }
    taskReply = () => json({ ...task, state: 'input_required', progress: 60, proposal })
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
    await tick(1000)
  }

  it('shows the proposal with its risk, the target and the speed, and accepts it', async () => {
    const c = wrap()
    await start(c)
    const group = q('[role="group"][aria-label="Proposal from the Network Agent"]', c)
    expect(c.textContent).toContain('Waiting for your answer') // the status card says the task waits for the user
    expect(group.textContent).toContain('Risk: HIGH')
    expect(group.textContent).toContain(proposal.summary)
    expect(group.textContent).toContain('15% → 10%')
    expect(group.textContent).toContain('50 → 30 Mbps')
    await click(qa('button', group).find((b) => b.textContent === 'Accept')!)
    await flush()
    expect(JSON.parse(String(fetchMock.mock.calls.find((call) => String(call[0]).includes('/decision'))?.[1]?.body))).toEqual({ accept: true })
    expect(c.textContent).toContain('Execution complete')
    expect(c.textContent).toContain('100%')
  })

  it('keeps the proposal when the answer cannot be sent to the server', async () => {
    const c = wrap()
    await start(c)
    decideReply = () => new Response('{"detail":"the network agent has already finished"}', { status: 409 })
    await click(qa('button', q('[role="group"]', c)).find((b) => b.textContent === 'Reject')!)
    await flush()
    // The task is still waiting for an answer: the failed decision is not shown on the card, the proposal stays.
    expect(q('[role="group"][aria-label="Proposal from the Network Agent"]', c)).toBeTruthy()
    expect(c.textContent).toContain('Waiting for your answer')
  })
})

describe('the effect report pop-up', () => {
  const start = async (c: HTMLElement) => {
    vi.useFakeTimers()
    chatReply = {
      engine: 'rules',
      actions: [
        { kind: 'task', intent: 'submit-task', success: true, taskId: 'task-1', params: { region: 'REGION-A', rateMbps: [], reserveBackupRatio: 50 }, message: 'sent' },
      ],
    }
    taskReply = () => json({ ...task, state: 'completed', progress: 100, final: true })
    await type(box(c), 'create a task')
    await click(send(c))
    await flush()
    await tick(1000)
  }

  it('opens from the completed task and shows the saved energy and the income', async () => {
    const c = wrap()
    await start(c)
    expect(c.textContent).toContain('Completed')
    await click(qa('button', c).find((b) => b.textContent === 'Completed')!)
    await flush()
    const dialog = q('[role="dialog"]')
    expect(dialog.textContent).toContain('Energy-saving effect')
    expect(dialog.textContent).toContain('REGION-A region')
    await tick(1000) // the numbers count up
    expect(dialog.textContent).toContain('Energy saved')
    expect(dialog.textContent).toContain('1200')
    expect(dialog.textContent).toContain('Total electricity-saving income')
    expect(dialog.textContent).toContain('860')
    expect(dialog.textContent).toContain('(12.5%)')
    expect(qa('svg[role="img"]', dialog).length).toBe(2) // the two tick gauges
  })

  it('shows the failure of the effect report in the pop-up', async () => {
    effectReply = () => new Response('{"detail":"no effect yet"}', { status: 404 })
    const c = wrap()
    await start(c)
    await click(qa('button', c).find((b) => b.textContent === 'Completed')!)
    await flush()
    expect(q('[role="dialog"]').textContent).toContain('no effect yet')
  })

  it('closes the pop-up with its close button', async () => {
    const c = wrap()
    await start(c)
    await click(qa('button', c).find((b) => b.textContent === 'Completed')!)
    await flush()
    expect(q('[role="dialog"]')).toBeTruthy()
    await click(q('[aria-label="Close"]'))
    await flush()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('says it is loading while the effect is on its way', async () => {
    let release: (r: Response) => void = () => {}
    effectReply = () => {
      return new Promise<Response>((r) => (release = r)) as unknown as Response
    }
    const c = wrap()
    await start(c)
    await click(qa('button', c).find((b) => b.textContent === 'Completed')!)
    expect(q('[role="dialog"]').textContent).toContain('Loading…')
    release(json(effect))
    await flush()
    expect(q('[role="dialog"]').textContent).toContain('Energy saved')
  })
})

describe('EffectReport', () => {
  it('counts the numbers up from zero', async () => {
    vi.useFakeTimers()
    const c = render(<EffectReport data={effect as never} />)
    expect(c.textContent).toContain('(0.0%)')
    await tick(1000)
    expect(c.textContent).toContain('1200')
    expect(c.textContent).toContain('(12.5%)')
    expect(c.textContent).toContain('(30.0%)')
  })

  it('shows the numbers at once when the user asked for less motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    const c = render(<EffectReport data={effect as never} />)
    expect(c.textContent).toContain('1200')
    expect(c.textContent).toContain('860')
  })
})
