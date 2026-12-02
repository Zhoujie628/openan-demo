// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The small building blocks: button variants, the two-step delete button, the modal, the menu and the panel frames.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Button } from '../src/components/ui/button'
import { ConfirmButton } from '../src/components/ui/confirm-button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../src/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../src/components/ui/dropdown-menu'
import { Cap, ErrorNote, Panel, Sub } from '../src/components/dashboard/panel'
import { LangProvider } from '../src/lib/i18n'
import { button, cleanup, click, q, qa, render, setupDom, tick } from './dom'

beforeEach(() => setupDom())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Button', () => {
  it('is a button that runs its click handler and passes the classes on', async () => {
    let clicked = 0
    const c = render(<Button onClick={() => clicked++} className="extra">Save</Button>)
    const el = q('button', c)
    expect(el.textContent).toBe('Save')
    expect(el.className).toContain('extra')
    await click(el)
    expect(clicked).toBe(1)
  })

  it('borrows the child element when it is used as a link', () => {
    const c = render(<Button asChild><a href="#/">Dashboard</a></Button>)
    expect(q('a', c).getAttribute('href')).toBe('#/')
    expect(c.querySelector('button')).toBeNull()
  })

  it('takes a size and a variant', () => {
    const c = render(<div><Button size="sm">small</Button><Button variant="destructive">delete</Button></div>)
    const [small, del] = qa('button', c)
    expect(small.className).toContain('min-h-8')
    expect(del.className).toContain('text-destructive')
  })
})

describe('ConfirmButton', () => {
  const wrap = (node: React.ReactNode) => <LangProvider initial="en">{node}</LangProvider>

  it('asks first and only deletes on the second click', async () => {
    let done = 0
    const c = render(wrap(<ConfirmButton label="Delete" confirm="Click again to delete" icon={null} onConfirm={() => done++} />))
    const el = q('button', c)
    expect(el.textContent).toContain('Delete')
    await click(el)
    expect(done).toBe(0)
    expect(el.textContent).toContain('Click again to delete')
    await click(el)
    expect(done).toBe(1)
    expect(el.textContent).toContain('Delete') // the question is over
  })

  it('forgets the question after four seconds', async () => {
    vi.useFakeTimers()
    let done = 0
    const c = render(wrap(<ConfirmButton label="Delete" confirm="Sure?" icon={null} onConfirm={() => done++} />))
    const el = q('button', c)
    await click(el)
    expect(el.textContent).toContain('Sure?')
    await tick(4000)
    expect(el.textContent).toContain('Delete')
    await click(el)
    expect(done).toBe(0) // the first click asks again
  })
})

describe('Dialog', () => {
  it('shows its title, description and the close button when open', () => {
    const c = render(
      <LangProvider initial="en">
        <Dialog open>
          <DialogContent>
            <DialogTitle>Energy-saving effect</DialogTitle>
            <DialogDescription>REGION-A region</DialogDescription>
            <p>body</p>
          </DialogContent>
        </Dialog>
      </LangProvider>,
    )
    const dialog = q('[role="dialog"]')
    expect(dialog.textContent).toContain('Energy-saving effect')
    expect(dialog.textContent).toContain('REGION-A region')
    expect(q('[aria-label="Close"]', dialog)).toBeTruthy()
    expect(c.querySelector('[role="dialog"]')).toBeNull() // it is drawn outside the page box, in a portal
  })

  it('reports a close request', async () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent><DialogTitle>t</DialogTitle></DialogContent>
      </Dialog>,
    )
    await click(q('[aria-label="Close"]'))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('offers a side drawer layout', () => {
    render(<Dialog open><DialogContent side="right"><DialogTitle>side</DialogTitle></DialogContent></Dialog>)
    expect(q('[role="dialog"]').className).toContain('inset-y-0')
  })
})

describe('DropdownMenu', () => {
  const Menu = ({ onPick, value }: { onPick: (v: string) => void; value: string }) => (
    <LangProvider initial="en">
      <DropdownMenu open>
        <DropdownMenuTrigger>menu</DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center">
          <DropdownMenuLabel>Pages</DropdownMenuLabel>
          <DropdownMenuItem current onClick={() => onPick('dashboard')}>Dashboard</DropdownMenuItem>
          <DropdownMenuItem asChild><a href="#/data">Test data</a></DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={value} onValueChange={onPick}>
            <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="zh">中文</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </LangProvider>
  )

  it('shows the labels, the items and the current one marked', async () => {
    const onPick = vi.fn()
    render(<Menu onPick={onPick} value="en" />)
    const menu = q('[role="menu"]')
    expect(menu.textContent).toContain('Pages')
    expect(menu.textContent).toContain('Dashboard')
    expect(menu.textContent).toContain('Test data')
    expect(button('Dashboard').className).toContain('font-semibold') // the page the user is on
    await click(button('Dashboard'))
    expect(onPick).toHaveBeenCalledWith('dashboard')
  })

  it('keeps the child element of an item used as a link', () => {
    render(<Menu onPick={() => {}} value="en" />)
    expect(q('[role="menu"] a').getAttribute('href')).toBe('#/data')
  })

  it('reports the chosen language of the radio group', async () => {
    const onPick = vi.fn()
    render(<Menu onPick={onPick} value="en" />)
    await click(button('中文'))
    expect(onPick).toHaveBeenCalledWith('zh')
  })
})

describe('Panel', () => {
  it('shows its title, the aside and the content', () => {
    const c = render(
      <LangProvider initial="en">
        <Panel title="Datasets" aside={<span>aside</span>}>
          <Sub title="Prices" aside={<span>right</span>} />
          <Cap>slots</Cap>
          <p>body</p>
        </Panel>
      </LangProvider>,
    )
    expect(q('section', c).getAttribute('aria-label')).toBe('Datasets')
    expect(c.textContent).toContain('Datasets')
    expect(c.textContent).toContain('aside')
    expect(c.textContent).toContain('Prices')
    expect(c.textContent).toContain('right')
    expect(c.textContent).toContain('slots')
    expect(c.textContent).toContain('body')
  })

  it('shows a failed load and retries it', async () => {
    const retry = vi.fn()
    const c = render(
      <LangProvider initial="en">
        <ErrorNote message="no backend" onRetry={retry} />
      </LangProvider>,
    )
    expect(q('[role="alert"]', c).textContent).toContain('no backend')
    await click(button('Retry', c))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('shows a failed load without a retry button when there is nothing to retry', () => {
    const c = render(
      <LangProvider initial="en">
        <ErrorNote message="no backend" />
      </LangProvider>,
    )
    expect(c.querySelector('button')).toBeNull()
  })
})
