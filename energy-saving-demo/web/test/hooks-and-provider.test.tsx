// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The async loader hook, the language provider (storage, page title, switching) and the class-name helper.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fill, LangProvider, T, t, useLang, useTr, type Lang } from '../src/lib/i18n'
import { useLoad } from '../src/lib/use-load'
import { cn } from '../src/lib/utils'
import { button, cleanup, click, flush, q, render, setupDom } from './dom'

beforeEach(() => {
  setupDom()
  localStorage.clear()
  document.documentElement.lang = ''
  document.title = ''
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useLoad', () => {
  function Loader({ loader }: { loader: () => Promise<string> }) {
    const { data, error, reload } = useLoad(loader)
    return (
      <div>
        <span data-testid="data">{data ?? '-'}</span>
        <span data-testid="error">{error ?? '-'}</span>
        <button type="button" onClick={reload}>
          reload
        </button>
      </div>
    )
  }

  it('shows what the loader returned', async () => {
    const c = render(<Loader loader={() => Promise.resolve('loaded')} />)
    await flush()
    expect(q('[data-testid="data"]', c).textContent).toBe('loaded')
    expect(q('[data-testid="error"]', c).textContent).toBe('-')
  })

  it('shows the message when the loader fails', async () => {
    const c = render(<Loader loader={() => Promise.reject(new Error('no backend'))} />)
    await flush()
    expect(q('[data-testid="error"]', c).textContent).toBe('no backend')
    expect(q('[data-testid="data"]', c).textContent).toBe('-')
  })

  it('loads again and clears the old error when it is retried', async () => {
    let fail = true
    const c = render(<Loader loader={() => (fail ? Promise.reject(new Error('no backend')) : Promise.resolve('second try'))} />)
    await flush()
    expect(q('[data-testid="error"]', c).textContent).toBe('no backend')
    fail = false
    await click(button('reload', c))
    await flush()
    expect(q('[data-testid="error"]', c).textContent).toBe('-')
    expect(q('[data-testid="data"]', c).textContent).toBe('second try')
  })
})

describe('the language provider', () => {
  function Switcher() {
    const { lang, setLang } = useLang()
    return (
      <div>
        <span data-testid="lang">{lang}</span>
        <span data-testid="text">
          <T>Dashboard</T>
        </span>
        <button type="button" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
          switch
        </button>
      </div>
    )
  }

  it('starts in Chinese unless English was chosen before', () => {
    const c = render(<LangProvider><Switcher /></LangProvider>)
    expect(q('[data-testid="lang"]', c).textContent).toBe('zh')
    expect(c.textContent).toContain('总览')
  })

  it('keeps the chosen language in the browser and marks the page', async () => {
    localStorage.setItem('lang', 'en')
    const c = render(<LangProvider><Switcher /></LangProvider>)
    expect(q('[data-testid="lang"]', c).textContent).toBe('en')
    expect(c.textContent).toContain('Dashboard')
    await flush()
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('Energy-Saving UC')
    expect(localStorage.getItem('lang')).toBe('en')
  })

  it('switches language on the page and remembers the choice', async () => {
    const c = render(<LangProvider><Switcher /></LangProvider>)
    await flush()
    expect(document.title).toBe('节电UC')
    await click(button('switch', c))
    await flush()
    expect(q('[data-testid="lang"]', c).textContent).toBe('en')
    expect(c.textContent).toContain('Dashboard')
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('Energy-Saving UC')
    expect(localStorage.getItem('lang')).toBe('en')
  })

  it('uses the language given to it, whatever the browser says', async () => {
    localStorage.setItem('lang', 'zh')
    const c = render(<LangProvider initial={'en' as Lang}><Switcher /></LangProvider>)
    expect(q('[data-testid="lang"]', c).textContent).toBe('en')
  })

  it('shows Chinese when the browser blocks local storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const c = render(<LangProvider><Switcher /></LangProvider>)
    expect(q('[data-testid="lang"]', c).textContent).toBe('zh')
    expect(c.textContent).toContain('总览')
  })

  it('gives Chinese and a no-op language change outside a provider', () => {
    function Bare() {
      const { lang, setLang } = useLang()
      const tr = useTr()
      return (
        <button type="button" onClick={() => setLang('en')}>
          {lang}:{tr('Dashboard')}
        </button>
      )
    }
    const c = render(<Bare />)
    expect(c.textContent).toBe('zh:总览')
  })

  it('marks a translatable constant without changing it', () => {
    expect(t('Dashboard')).toBe('Dashboard')
    expect(fill('no placeholders')).toBe('no placeholders')
  })
})

describe('cn', () => {
  it('keeps the last of two conflicting steps of the same utility', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
    expect(cn('text-sm', false, undefined, 'font-bold')).toBe('text-sm font-bold')
  })
})
