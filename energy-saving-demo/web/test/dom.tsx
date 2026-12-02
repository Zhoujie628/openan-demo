// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// Small rendering harness for the tests: React 19 + jsdom, no third-party test library.
// It renders into a container, drives real DOM events and flushes the promise work the components start.

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { vi } from 'vitest'

/* ---- browser APIs jsdom does not implement (external boundary only) ---- */

const WIDTH = 480 // px a chart box reports, so the SVG charts draw at a real size
const HEIGHT = 240

export function setupDom() {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => WIDTH })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => HEIGHT })
  HTMLElement.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, toJSON: () => ({}) } as DOMRect
  }
  // The pointer position on a chart is read from the box of the drawn element.
  SVGElement.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, top: 0, left: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, toJSON: () => ({}) } as DOMRect
  }
  // A box observer that reports the size once, as a real one does when it starts to observe.
  class ResizeObserverStub {
    private cb: ResizeObserverCallback
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb
    }
    observe(el: Element) {
      this.cb([{ target: el, contentRect: { width: WIDTH, height: HEIGHT } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)
    }
    unobserve() {}
    disconnect() {}
  }
  ;(window as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub
  ;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub

  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia

  // jsdom does not scroll; the components only use it to follow their own log / the top of the page.
  Element.prototype.scrollTo = () => {}
  window.scrollTo = (() => {}) as typeof window.scrollTo
  Element.prototype.scrollIntoView = () => {}

  // Animation frames: a timer, so fake timers can drive the count-up of the effect report. The frame reports a time far
  // enough ahead for the animation to be over, because fake timers do not move performance.now().
  if (!window.requestAnimationFrame) {
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(performance.now() + 1000), 16)) as typeof requestAnimationFrame
    window.cancelAnimationFrame = ((id: number) => clearTimeout(id)) as typeof cancelAnimationFrame
  }

  // Downloads of the export workbook.
  if (!URL.createObjectURL) {
    URL.createObjectURL = () => 'blob:mock'
    URL.revokeObjectURL = () => {}
  }
  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
}

/* ---- rendering ---- */

const roots: { root: Root; container: HTMLElement }[] = []

export function render(node: React.ReactNode): HTMLElement {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  roots.push({ root, container })
  act(() => root.render(node))
  return container
}

export function cleanup() {
  for (const { root, container } of roots.splice(0)) {
    act(() => root.unmount())
    container.remove()
  }
  document.body.innerHTML = ''
}

/** Let the promises the components started (fetch mocks, state updates) settle, inside act. */
export async function flush(times = 4) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve()
      // Reading the body of a mocked answer takes an event-loop turn; fake timers have none to give.
      if (!vi.isFakeTimers()) await new Promise<void>((done) => setTimeout(done, 0))
    })
  }
}

/** Advance fake timers and let the work they started settle. */
export async function tick(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  await flush()
}

/* ---- DOM queries and events ---- */

export const q = <T extends Element = HTMLElement>(sel: string, from: ParentNode = document): T => {
  const el = from.querySelector<T>(sel)
  if (!el) throw new Error(`no element matching ${sel}`)
  return el
}
export const qa = <T extends Element = HTMLElement>(sel: string, from: ParentNode = document): T[] => [...from.querySelectorAll<T>(sel)]

/** The first button (or element with a button-like role) whose text holds `text`. */
export const button = (text: string, from: ParentNode = document): HTMLElement => {
  const hit = qa<HTMLElement>('button, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="tab"], [role="radio"], a', from).find((el) =>
    (el.textContent ?? '').includes(text),
  )
  if (!hit) throw new Error(`no button with text ${text}`)
  return hit
}
export const byText = (text: string, from: ParentNode = document): HTMLElement => {
  const hit = qa<HTMLElement>('*', from).find((el) => el.children.length === 0 && (el.textContent ?? '').includes(text))
  if (!hit) throw new Error(`no element with text ${text}`)
  return hit
}

export const click = async (el: EventTarget) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) })
  await flush()
}

export const pointerDown = async (el: Element) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })) })
  await flush()
}
export const pointerMove = async (el: Element, clientX: number) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX })) })
  await flush()
}
export const pointerLeave = async (el: Element) => {
  // React builds its pointerleave from the native pointerout.
  await act(async () => { el.dispatchEvent(new MouseEvent('pointerout', { bubbles: true })) })
  await flush()
}
export const mouseMove = async (el: Element, clientX: number) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX })) })
  await flush()
}
export const mouseLeave = async (el: Element) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })) })
  await flush()
}

const setValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) => {
  const proto = Object.getPrototypeOf(el) as object
  const desc = Object.getOwnPropertyDescriptor(proto, 'value')
  desc?.set?.call(el, value)
}

/** Type into an input/textarea: the value is set the way the browser does it and the input event is fired. */
export const type = async (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) => {
  await act(async () => {
    setValue(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await flush()
}

/** Blur (leaving a field), which is what the price grid listens to. React builds onBlur from the native focusout. */
export const blur = async (el: HTMLElement) => {
  await act(async () => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
  await flush()
}

export const keyDown = async (el: Element, key: string, init: KeyboardEventInit = {}) => {
  await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })) })
  await flush()
}

export const fire = async (el: Element, event: Event) => {
  await act(async () => { el.dispatchEvent(event) })
  await flush()
}
