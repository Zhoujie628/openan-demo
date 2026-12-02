// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The Save Strategy page: the summary of the latest batch, the daily plan and its windows, the battery schedule, the
// price import, the network elements and the Deployment export — with what the page shows when the server refuses.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StrategyConfigPage from './pages/StrategyConfigPage';
import { tr, trMsg } from './i18n';
import { button, cleanup, click, dropFile, fire, flush, q, qa, render, setupDom, tick, type } from '../test/dom.testlib';

const config = {
  standby_duration: 120,
  discharge_duration: 60,
  price_granularity: 1,
  energy_saving_status: 'idle',
  energy_saving_effect_progress: 0,
  energy_saving_region: 'REGION-A',
  reserve_backup_ratio: 50,
};
const prices = [
  { id: 1, batchId: 7, priceDate: '2026-03-03', timeSlot: '00:00-01:00', priceValue: 0.2 },
  { id: 2, batchId: 7, priceDate: '2026-03-03', timeSlot: '01:00-02:00', priceValue: 0.9 },
  { id: 3, batchId: 7, priceDate: '2026-03-04', timeSlot: '00:00-01:00', priceValue: 0.5 },
  { id: 4, batchId: 7, priceDate: '2026-03-04', timeSlot: '01:00-02:00', priceValue: 0.5 },
];
const strategies = [
  { id: 1, batchId: 7, strategyDate: '2026-03-03', startTime: '00:00', endTime: '01:00', stage: 'LOW' },
  { id: 2, batchId: 7, strategyDate: '2026-03-03', startTime: '01:00', endTime: '02:00', stage: 'PEAK' },
  { id: 3, batchId: 7, strategyDate: '2026-03-04', startTime: '00:00', endTime: '24:00', stage: 'FLAT' },
];
const nes = [
  { id: 1, name: 'ZZ-Site-001', generationMode: 'Fixed', dischargeThreshold: 80, targetDuration: null },
  { id: 2, name: 'ZZ-Site-002', generationMode: 'Dynamic', dischargeThreshold: 70, targetDuration: 120 },
];

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });
const fail = (message: string, status = 500) => json({ message }, { status });

let state: {
  config: typeof config;
  nes: typeof nes;
  prices: typeof prices;
  strategies: typeof strategies;
};
let overrides: Record<string, () => Response>;
let calls: { url: string; init?: RequestInit }[];
let exportReply: () => Response;
let downloads: string[]; // the files the page hands to the browser, by name

beforeEach(() => {
  setupDom();
  state = { config: { ...config }, nes: [...nes], prices: [...prices], strategies: [...strategies] };
  overrides = {};
  calls = [];
  downloads = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.getAttribute('download') ?? '');
  });
  exportReply = () =>
    new Response('workbook', {
      status: 200,
      headers: {
        'X-Export-Summary': encodeURIComponent(JSON.stringify({ filled: ['星期一'], empty: ['星期二', '星期三'] })),
        'Content-Disposition': `attachment; filename="strategy.xlsx"; filename*=UTF-8''${encodeURIComponent('策略.xlsx')}`,
      },
    });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      const u = String(url);
      for (const [key, make] of Object.entries(overrides)) if (u.endsWith(key)) return make();
      if (u.endsWith('/api/config')) return json(state.config);
      if (u.endsWith('/api/network-elements') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        state.nes = [...state.nes, { id: 9, name: body.name, generationMode: body.generationMode, dischargeThreshold: body.dischargeThreshold ?? 0, targetDuration: body.targetDuration ?? null }];
        return json(state.nes[state.nes.length - 1]);
      }
      if (u.endsWith('/api/network-elements')) return json(state.nes);
      if (u.includes('/api/network-elements/') && init?.method === 'DELETE') {
        const id = Number(u.split('/').pop());
        state.nes = state.nes.filter((n) => n.id !== id);
        return json({ ok: true });
      }
      if (u.endsWith('/api/price/import')) return json({ success: true, count: 96, batchId: 8, message: 'Import succeeded, strategy auto-generated', strategies: [] });
      if (u.endsWith('/api/price/latest')) return json(state.prices);
      if (u.endsWith('/api/strategy/latest')) return json(state.strategies);
      if (u.endsWith('/api/strategy/generate')) return json({ batchId: 7, notExecuted: ['2026-03-04'], warnings: ['one day was skipped'] });
      if (u.endsWith('/api/strategy/export')) return exportReply();
      return json({});
    })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const open = async () => {
  const c = render(<StrategyConfigPage />);
  await flush();
  return c;
};

const kpis = (c: HTMLElement) => qa('.kpi', c);
const kpi = (c: HTMLElement, label: string) => kpis(c).find((k) => k.textContent?.includes(label))!;

describe('the summary of the latest batch', () => {
  it('shows the batch, the dates, the planned days, the prices and the battery schedule', async () => {
    const c = await open();
    expect(kpi(c, tr('Price batch')).textContent).toContain('#7');
    expect(kpi(c, tr('Price batch')).textContent).toContain('2026-03-03 → 2026-03-04');
    expect(kpi(c, tr('Days planned')).textContent).toContain('1');
    expect(kpi(c, tr('Days planned')).textContent).toContain('/ 2');
    expect(kpi(c, tr('Days planned')).textContent).toContain(tr('{n} day(s) single tier — no shifting', { n: 1 }));
    expect(kpi(c, tr('Valley · peak price')).textContent).toContain('0.20 · 0.90');
    expect(kpi(c, tr('Peak–valley spread')).textContent).toContain('0.70');
    expect(kpi(c, tr('Battery schedule')).textContent).toContain('2 h · 1 h');
    expect(kpi(c, tr('Network elements')).textContent).toContain('2');
    expect(kpi(c, tr('Network elements')).textContent).toContain(tr('{fixed} fixed · {dynamic} dynamic', { fixed: 1, dynamic: 1 }));
  })

  it('says every day has a plan when no day is single tier', async () => {
    state.strategies = [
      ...strategies.slice(0, 2),
      { id: 4, batchId: 7, strategyDate: '2026-03-04', startTime: '00:00', endTime: '01:00', stage: 'LOW' },
    ];
    const c = await open();
    expect(kpi(c, tr('Days planned')).textContent).toContain(tr('Every day has a plan'));
    expect(kpi(c, tr('Days planned')).textContent).toContain('2');
  })
});

describe('the daily plan', () => {
  it('draws the day the page opens: its chips, its chart and its windows', async () => {
    const c = await open();
    const chips = qa('.date-chip', c);
    expect(chips.length).toBe(2);
    expect(chips[0].getAttribute('aria-selected')).toBe('true'); // the first day is the one shown
    expect(chips[0].textContent).toContain(tr('Tue'));
    expect(chips[0].textContent).toContain('03-03');
    expect(chips[1].textContent).toContain(tr('Wed'));
    expect(q('svg[role="img"]', c).getAttribute('aria-label')).toBe('Electricity price and charge/discharge windows over the day');
    const segments = qa('.segment', c);
    expect(segments.length).toBe(2);
    expect(segments[0].textContent).toContain('00:00–01:00');
    expect(segments[0].textContent).toContain(tr('Charge'));
    expect(segments[0].textContent).toContain('LOW');
    expect(segments[0].textContent).toContain('1 h');
    expect(segments[1].textContent).toContain(tr('Discharge'));
  })

  it('opens another day from its chip and shows the prices under the chart', async () => {
    const c = await open();
    await click(qa('.date-chip', c)[1]);
    const details = q('details.price-details', c);
    expect(details.textContent).toContain(tr('Price slots of {day} ({n})', { day: '2026-03-04', n: 2 }));
    expect(qa('.price-cell span.mono', c).map((el) => el.textContent)).toEqual(['00:00-01:00', '01:00-02:00']);
    expect(qa('.price-cell b', c).map((el) => el.textContent)).toEqual(['0.50', '0.50']);
  })

  it('says a single-tier day has no charging or discharging', async () => {
    state.strategies = strategies.slice(0, 2);
    const c = await open();
    await click(qa('.date-chip', c)[1]);
    expect(q('.muted-note', c).textContent).toContain(tr('Single price tier on {day}: no charging or discharging for this day.', { day: '2026-03-04' }));
    expect(q('.date-chip.unplanned', c)).toBeTruthy();
    expect(qa('.date-chip', c)[1].getAttribute('title')).toBe(tr('Single price tier — no charging or discharging'));
  })

  it('marks today on its chip', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 3, 10, 0, 0));
    const c = await open();
    expect(q('.date-chip', c).textContent).toContain(tr('today'));
  })

  it('asks for a price file instead of drawing a plan when nothing was imported', async () => {
    state.prices = [];
    state.strategies = [];
    state.nes = [];
    const c = await open();
    expect(q('.empty-hero', c).textContent).toContain(tr('No price data yet'));
    expect(button(tr('Download sample price file'), c).getAttribute('href')).toBe('/api/price/sample.xlsx');
    expect(kpi(c, tr('Price batch')).textContent).toContain('—');
    expect(kpi(c, tr('Valley · peak price')).textContent).toContain('—');
    expect(kpi(c, tr('Peak–valley spread')).textContent).toContain('—');
    expect(kpi(c, tr('Network elements')).textContent).toContain(tr('None added yet'));
  })

  it('regenerates the strategy and says which days have no plan', async () => {
    const c = await open();
    await click(button(tr('Regenerate'), c));
    const toast = q('.toast', c);
    expect(toast.textContent).toContain(tr('Strategy regenerated from batch {batch}.', { batch: 7 }));
    expect(toast.textContent).toContain(tr(' No charging or discharging on {dates}.', { dates: '2026-03-04' }));
    expect(toast.textContent).toContain('one day was skipped');
    expect(toast.getAttribute('class')).toContain('ok');
  })

  it('shows a warning toast when the regeneration fails', async () => {
    overrides['/api/strategy/generate'] = () => fail('no prices to plan');
    const c = await open();
    await click(button(tr('Regenerate'), c));
    expect(q('.toast.bad', c).textContent).toContain('no prices to plan');
  })
});

describe('the battery schedule', () => {
  it('saves the charge and discharge time and says the plan must be regenerated', async () => {
    const c = await open();
    await type(q('#standby', c), '90');
    await type(q('#discharge', c), '45');
    expect(q('aside.setup', c).textContent).toContain('1.5 h');
    await click(button(tr('Save schedule'), c));
    const post = calls.find((call) => call.url.endsWith('/api/config') && call.init?.method === 'POST');
    expect(JSON.parse(String(post?.init?.body))).toEqual({ standby_duration: 90, discharge_duration: 45 });
    expect(q('.toast', c).textContent).toContain(tr('Schedule saved — regenerate the strategy to apply it.'));
  })

  it('says only that the schedule is saved when there are no prices yet', async () => {
    state.prices = [];
    state.strategies = [];
    const c = await open();
    await click(button(tr('Save schedule'), c));
    expect(q('.toast', c).textContent).toContain(tr('Schedule saved.'));
  })

  it('shows a warning when the schedule cannot be saved', async () => {
    overrides['/api/config'] = () => fail('the duration is out of range', 400);
    const c = await open();
    expect(q('.banner.bad', c).textContent).toContain('the duration is out of range'); // the load fails first
    await click(button(tr('Save schedule'), c));
    expect(qa('.toast.bad', c).length).toBeGreaterThan(0);
  })

  it('shows a banner when the page cannot load its data', async () => {
    overrides['/api/price/latest'] = () => fail('the price table is locked', 503);
    const c = await open();
    expect(q('.banner.bad', c).textContent).toContain(tr('Could not load the data from the backend ({msg}). Is the server running? Reload the page.', { msg: 'the price table is locked' }));
  })
});

describe('the price slot length', () => {
  it('marks the current slot length and saves another one', async () => {
    const c = await open();
    const radios = qa('[role="radio"]', q('.segmented', c));
    expect(radios.map((r) => r.textContent)).toEqual(['15 min', '30 min', '60 min'].map((label) => tr(label)));
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
    expect(q('.segmented', c).parentElement?.textContent).toContain(tr('{n} price rows per day', { n: 24 }));
    await click(radios[0]);
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/api/config') && call.init?.method === 'POST')?.init?.body))).toEqual({ price_granularity: 0.25 });
    expect(q('.toast', c).textContent).toContain(tr('Price slots set to {label} ({rows} rows per day). The sample file follows this setting.', { label: tr('15 min'), rows: 96 }));
  })

  it('asks for a slot length when the configuration has none', async () => {
    state.config = { ...config, price_granularity: 0 };
    const c = await open();
    expect(q('.segmented', c).parentElement?.textContent).toContain(tr('Choose a slot length'));
    expect(qa('[role="radio"]', q('.segmented', c)).every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
  })
});

describe('the price import', () => {
  const dropzone = (c: HTMLElement) => q('.dropzone', c);

  it('takes a file dropped on the page and imports it', async () => {
    const c = await open();
    const zone = dropzone(c);
    expect(zone.textContent).toContain(tr('Drop the price file here'));
    await fire(zone, new Event('dragover', { bubbles: true, cancelable: true }));
    expect(zone.getAttribute('class')).toContain('over');
    await fire(zone, new Event('dragleave', { bubbles: true }));
    expect(zone.getAttribute('class')).not.toContain('over');
    await dropFile(zone, new File(['x'], 'prices.xlsx'));
    expect(zone.textContent).toContain('prices.xlsx');
    expect(zone.getAttribute('class')).toContain('has-file');

    await click(button(tr('Import & generate'), c));
    const importCall = calls.find((call) => call.url.endsWith('/api/price/import'));
    expect(importCall?.init?.method).toBe('POST');
    expect((importCall?.init?.body as FormData).get('file')).toBeTruthy();
    expect(q('.toast', c).textContent).toContain(tr('{message} — {count} price rows, batch {batch}.', { message: trMsg('Import succeeded, strategy auto-generated'), count: 96, batch: 8 }));
    expect(zone.textContent).toContain(tr('Drop the price file here')); // the file is taken
  })

  it('takes a file chosen with the file picker', async () => {
    const c = await open();
    const input = q('input[type="file"]', c) as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'chosen.csv')] });
    await fire(input, new Event('change', { bubbles: true }));
    expect(dropzone(c).textContent).toContain('chosen.csv');
  })

  it('will not import before a file is chosen', async () => {
    const c = await open();
    expect((button(tr('Import & generate'), c) as HTMLButtonElement).disabled).toBe(true);
  })

  it('shows a warning when the import fails', async () => {
    overrides['/api/price/import'] = () => fail('the sheet has no price column', 422);
    const c = await open();
    await dropFile(dropzone(c), new File(['x'], 'bad.xlsx'));
    await click(button(tr('Import & generate'), c));
    expect(q('.toast.bad', c).textContent).toContain('the sheet has no price column');
  })
});

describe('the network elements', () => {
  it('lists them with their mode and their setting', async () => {
    const c = await open();
    const items = qa('.ne-item', c);
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('ZZ-Site-001');
    expect(items[0].textContent).toContain(tr('Fixed'));
    expect(items[0].textContent).toContain(tr('stop < {n}%', { n: 80 }));
    expect(items[1].textContent).toContain(tr('Dynamic'));
    expect(items[1].textContent).toContain(tr('backup {n} min', { n: 120 }));
  })

  it('says there are none yet', async () => {
    state.nes = [];
    const c = await open();
    expect(q('.ne-list', c).textContent).toContain(tr('No network elements yet.'));
  })

  it('adds a fixed element with its threshold', async () => {
    state.nes = [];
    const c = await open();
    expect(q('.ne-form', c).textContent).toContain(tr('Stop discharging below'));
    await type(q('#ne-name', c), 'ZZ-Site-009');
    await type(q('.ne-form input[type="number"]', c), '75');
    await click(button(tr('Add network element'), c));
    const post = calls.find((call) => call.url.endsWith('/api/network-elements') && call.init?.method === 'POST');
    expect(JSON.parse(String(post?.init?.body))).toEqual({ name: 'ZZ-Site-009', generationMode: 'Fixed', dischargeThreshold: 75, targetDuration: undefined });
    expect(q('.toast', c).textContent).toContain(tr('Network element {name} added.', { name: 'ZZ-Site-009' }));
    expect((q('#ne-name', c) as HTMLInputElement).value).toBe('');
    expect(qa('.ne-item', c).length).toBe(1);
  })

  it('adds a dynamic element with its backup duration', async () => {
    state.nes = [];
    const c = await open();
    await click(qa('[role="radio"]', q('.segmented.small', c))[1]); // Dynamic
    expect(q('.ne-form', c).textContent).toContain(tr('Keep backup for'));
    await type(q('#ne-name', c), 'ZZ-Site-010');
    await type(q('.ne-form input[type="number"]', c), '180');
    await click(button(tr('Add network element'), c));
    const post = calls.find((call) => call.url.endsWith('/api/network-elements') && call.init?.method === 'POST');
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({ name: 'ZZ-Site-010', generationMode: 'Dynamic', targetDuration: 180 });
  })

  it('waits for a name before it adds one', async () => {
    const c = await open();
    expect((button(tr('Add network element'), c) as HTMLButtonElement).disabled).toBe(true);
  })

  it('shows a warning when the element cannot be added', async () => {
    overrides['/api/network-elements'] = () => fail('the name is taken', 409);
    const c = await open();
    await type(q('#ne-name', c), 'ZZ-Site-001');
    await click(button(tr('Add network element'), c));
    expect(q('.toast.bad', c).textContent).toContain('the name is taken');
  })

  it('deletes an element after asking, and keeps it when the user says so', async () => {
    const c = await open();
    const first = qa('.ne-item', c)[0];
    await click(q('.icon-btn', first));
    expect(q('.confirm', c).textContent).toContain(tr('Delete'));
    await click(button(tr('Keep'), q('.confirm', c)));
    expect(c.querySelector('.confirm')).toBeNull();
    expect(state.nes.length).toBe(2);

    await click(q('.icon-btn', qa('.ne-item', c)[0]));
    await click(button(tr('Delete'), q('.confirm', c)));
    expect(calls.some((call) => call.url.endsWith('/api/network-elements/1') && call.init?.method === 'DELETE')).toBe(true);
    expect(q('.toast', c).textContent).toContain(tr('Network element {name} deleted.', { name: 'ZZ-Site-001' }));
    expect(qa('.ne-item', c).length).toBe(1);
  })

  it('shows a warning when an element cannot be deleted', async () => {
    overrides['/api/network-elements/1'] = () => fail('the element is in use', 409);
    const c = await open();
    await click(q('.icon-btn', qa('.ne-item', c)[0]));
    await click(button(tr('Delete'), q('.confirm', c)));
    expect(q('.toast.bad', c).textContent).toContain('the element is in use');
  })
});

describe('the Deployment export', () => {
  const openDialog = async (c: HTMLElement) => {
    await click(button(tr('Export to Deployment'), q('.head-actions', c)));
    return q('.dialog', c);
  };

  it('links to the CSV of the latest strategy and to the sample price file', async () => {
    const c = await open();
    expect(q('.head-actions a', c).getAttribute('href')).toBe('/api/strategy/export.csv');
    expect(q('a[href="/api/price/sample.xlsx"]', c)).toBeTruthy();
  })

  it('cannot export before there is a strategy', async () => {
    state.strategies = [];
    const c = await open();
    expect((button(tr('Export to Deployment'), q('.head-actions', c)) as HTMLButtonElement).disabled).toBe(true);
  })

  it('shows the sheets the export would fill and empty, and closes on cancel', async () => {
    const c = await open();
    const dialog = await openDialog(c);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(q('#export-title', dialog).textContent).toBe(tr('Export to Deployment'));
    expect(q('.template-card', dialog).textContent).toContain(tr('By weekday'));
    const sheets = qa('.sheet', dialog);
    expect(sheets.length).toBe(7);
    // The two days of the latest batch are a Tuesday and a Wednesday.
    expect(qa('.sheet.empty', dialog).map((s) => s.textContent)).toEqual(['星期日', '星期一', '星期四', '星期五', '星期六']);
    await click(button(tr('Cancel'), dialog));
    expect(c.querySelector('.dialog')).toBeNull();
  })

  it('fills the empty sheets with the plan of a chosen day', async () => {
    const c = await open();
    const dialog = await openDialog(c);
    expect(qa('.sheet.empty', dialog).length).toBe(5);
    await type(q('#apply-date', dialog), '2026-03-04');
    expect(qa('.sheet.empty', dialog).length).toBe(0); // a chosen day fills them all
    await click(button(tr('Download Excel'), dialog));
    const exportCall = calls.find((call) => call.url.endsWith('/api/strategy/export'));
    expect(JSON.parse(String(exportCall?.init?.body))).toEqual({ template: 'day', applyDateToEmpty: '2026-03-04' });
  })

  it('downloads the workbook and says how many sheets it filled', async () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL');
    const c = await open();
    const dialog = await openDialog(c);
    await click(button(tr('Download Excel'), dialog));
    expect(downloads).toEqual(['策略.xlsx']); // the browser is handed a download with that name
    expect(createUrl).toHaveBeenCalled();
    expect(c.querySelector('.dialog')).toBeNull(); // the pop-up closes on a download
    const toast = q('.toast', c).textContent ?? '';
    expect(toast).toContain(tr('Downloaded {file} — {n} sheet(s) filled.', { file: '策略.xlsx', n: 1 }));
    expect(toast).toContain(tr(' Empty sheets: {list}.', { list: '星期二, 星期三' }));
  })

  it('shows a failed export inside the dialog, where a toast cannot be seen', async () => {
    exportReply = () => fail('the last strategy batch is empty', 409);
    const c = await open();
    const dialog = await openDialog(c);
    await click(button(tr('Download Excel'), dialog));
    expect(q('.dialog', c).getAttribute('role')).toBe('dialog'); // still open
    expect(q('.banner.bad', q('.dialog', c)).textContent).toContain('the last strategy batch is empty');
  })

  it('closes when the page around the dialog is clicked, but not when the dialog itself is', async () => {
    const c = await open();
    const dialog = await openDialog(c);
    await click(q('.dialog', c));
    expect(c.querySelector('.dialog')).toBeTruthy();
    await click(q('.overlay', c));
    expect(c.querySelector('.dialog')).toBeNull();
  })
});

describe('the toasts', () => {
  it('go away by themselves and can be dismissed', async () => {
    vi.useFakeTimers();
    const c = await open();
    await click(button(tr('Regenerate'), c));
    expect(qa('.toast', c).length).toBe(1);
    await tick(6000);
    expect(qa('.toast', c).length).toBe(0);

    await click(button(tr('Regenerate'), c));
    expect(qa('.toast', c).length).toBe(1);
    await click(q('.toast-x', c));
    expect(qa('.toast', c).length).toBe(0);
  })

  it('a warning stays longer than a success', async () => {
    vi.useFakeTimers();
    overrides['/api/strategy/generate'] = () => fail('no prices to plan');
    const c = await open();
    await click(button(tr('Regenerate'), c));
    expect(qa('.toast.bad', c).length).toBe(1);
    await tick(6000);
    expect(qa('.toast.bad', c).length).toBe(1); // still there
    await tick(3000);
    expect(qa('.toast.bad', c).length).toBe(0);
  })
});
