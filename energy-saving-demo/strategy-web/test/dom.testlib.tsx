// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// Small rendering harness for the tests: React 18 + jsdom, no third-party test library.
// It renders into a container, drives real DOM events and flushes the promise work the page starts.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

/** The box a chart reports, in pixels. */
const WIDTH = 480;
const HEIGHT = 240;

export function setupDom(): void {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => WIDTH });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => HEIGHT });
  HTMLElement.prototype.getBoundingClientRect = function (): DOMRect {
    return { x: 0, y: 0, top: 0, left: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, toJSON: () => ({}) } as DOMRect;
  };
  SVGElement.prototype.getBoundingClientRect = function (): DOMRect {
    return { x: 0, y: 0, top: 0, left: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, toJSON: () => ({}) } as DOMRect;
  };
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollTo = () => {};
  window.scrollTo = (() => {}) as typeof window.scrollTo;
  if (!URL.createObjectURL) {
    URL.createObjectURL = () => 'blob:mock';
    URL.revokeObjectURL = () => {};
  }
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
}

const roots: { root: Root; container: HTMLElement }[] = [];

export function render(node: React.ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push({ root, container });
  act(() => root.render(node));
  return container;
}

export function cleanup(): void {
  for (const { root, container } of roots.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  document.body.innerHTML = '';
}

/** Let the promises the page started (fetch mocks, state updates) settle, inside act. */
export async function flush(times = 4): Promise<void> {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
      // Reading the body of a mocked answer takes an event-loop turn; fake timers have none to give.
      if (!vi.isFakeTimers()) await new Promise<void>((done) => setTimeout(done, 0));
    });
  }
}

/** Advance fake timers and let the work they started settle. */
export async function tick(ms: number): Promise<void> {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  await flush();
}

export const q = <T extends Element = HTMLElement>(sel: string, from: ParentNode = document): T => {
  const el = from.querySelector<T>(sel);
  if (!el) throw new Error(`no element matching ${sel}`);
  return el;
};
export const qa = <T extends Element = HTMLElement>(sel: string, from: ParentNode = document): T[] => [...from.querySelectorAll<T>(sel)];

/** The first button (or element with a button-like role) whose text holds `text`. */
export const button = (text: string, from: ParentNode = document): HTMLElement => {
  const hit = qa<HTMLElement>('button, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="tab"], [role="radio"], a', from).find((el) =>
    (el.textContent ?? '').includes(text)
  );
  if (!hit) throw new Error(`no button with text ${text}`);
  return hit;
};

export const click = async (el: EventTarget): Promise<void> => {
  await act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
  await flush();
};

/** A mouse press, which is what the menus listen to. */
export const mouseDown = async (el: EventTarget): Promise<void> => {
  await act(async () => { el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })); });
  await flush();
};

export const mouseMove = async (el: Element, clientX: number): Promise<void> => {
  await act(async () => { el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX })); });
  await flush();
};
export const mouseLeave = async (el: Element): Promise<void> => {
  await act(async () => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); });
  await flush();
};

const setValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void => {
  const proto = Object.getPrototypeOf(el) as object;
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  desc?.set?.call(el, value);
};

/** Type into a field or pick an option: the value is set the way the browser does it and the events are fired. */
export const type = async (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): Promise<void> => {
  await act(async () => {
    setValue(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush();
};

export const keyDown = async (el: Element, key: string, init: KeyboardEventInit = {}): Promise<void> => {
  await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })); });
  await flush();
};

export const fire = async (el: Element, event: Event): Promise<void> => {
  await act(async () => { el.dispatchEvent(event); });
  await flush();
};

/** Drop a file on an element, as a drag and drop does. */
export const dropFile = async (el: Element, file: File): Promise<void> => {
  await act(async () => {
    const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown };
    event.dataTransfer = { files: [file] };
    el.dispatchEvent(event);
  });
  await flush();
};
