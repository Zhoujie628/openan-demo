// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The day chart: the price step line, the charge and discharge bands, the stage strip, and the tip under the pointer.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DayStrategyChart, { STAGE_LABEL } from './components/DayStrategyChart';
import { tr } from './i18n';
import { cleanup, mouseLeave, mouseMove, q, qa, render, setupDom } from '../test/dom.testlib';

const prices = [
  { timeSlot: '00:00-06:00', priceValue: 0.2 },
  { timeSlot: '06:00-12:00', priceValue: 0.5 },
  { timeSlot: '12:00-18:00', priceValue: 0.9 },
  { timeSlot: '18:00-24:00', priceValue: 0.6 },
];
const segments = [
  { startTime: '00:00', endTime: '06:00', stage: 'LOW' as const },
  { startTime: '12:00', endTime: '18:00', stage: 'PEAK' as const },
];

beforeEach(() => setupDom());
afterEach(() => cleanup());

describe('DayStrategyChart', () => {
  it('says so when the day has no prices', () => {
    const c = render(<DayStrategyChart prices={[]} segments={[]} />);
    expect(c.textContent).toBe(tr('No price data for this day'));
    expect(c.querySelector('svg')).toBeNull();
  });

  it('draws the price line, its area, the grid and the hours of the day', () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    const svg = q('svg', c);
    expect(svg.getAttribute('aria-label')).toBe('Electricity price and charge/discharge windows over the day');
    expect(svg.getAttribute('viewBox')).toBe('0 0 760 230');
    expect(q('.price-line', c).getAttribute('d')).toBeTruthy();
    expect(q('.price-area', c).getAttribute('d')).toContain('Z'); // the area under the line
    expect(qa('.grid-line', c).length).toBeGreaterThan(2); // the price ticks
    expect(qa('.axis-label', c).map((t) => t.textContent)).toEqual(expect.arrayContaining(['00:00', '12:00', '24:00']));
  });

  it('shades the charge and discharge windows but not the idle ones', () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    const bands = qa('.band', c);
    expect(bands.length).toBe(2); // the FLAT segments are not drawn as bands
    expect(bands[0].getAttribute('class')).toContain('band-LOW');
    expect(bands[1].getAttribute('class')).toContain('band-PEAK');
    expect(Number(bands[1].getAttribute('width'))).toBeGreaterThan(0);
  });

  it('writes the stage of each window under the chart', () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    const strip = qa('.strip-seg', c);
    expect(strip.length).toBe(2);
    expect(strip[0].getAttribute('title')).toBe(`00:00–06:00 ${tr('Charge')}`);
    expect(strip[0].textContent).toBe(STAGE_LABEL.LOW);
  });

  it('draws one idle window for the whole day when the strategy has none', () => {
    const c = render(<DayStrategyChart prices={prices} segments={[]} />);
    const strip = qa('.strip-seg', c);
    expect(strip.length).toBe(1);
    expect(strip[0].getAttribute('class')).toContain('strip-FLAT');
    expect(strip[0].getAttribute('style')).toContain('100%');
    expect(strip[0].textContent).toBe(STAGE_LABEL.FLAT); // the whole day is long enough for its label
  });

  it('hides the labels of the strip when it is used compactly', () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} compact />);
    expect(q('div', c).className).toContain('compact');
    expect(qa('.strip-seg', c).every((s) => s.textContent === '')).toBe(true);
  });

  it('names price, charge, discharge and idle in the legend', () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    expect(c.textContent).toContain(tr('Price (CNY/kWh)'));
    expect(c.textContent).toContain(tr('Charge · LOW'));
    expect(c.textContent).toContain(tr('Discharge · PEAK'));
    expect(c.textContent).toContain(tr('Idle · FLAT'));
  })

  it('shows the time, the price and the stage under the pointer', async () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    const svg = q('svg', c);
    expect(c.querySelector('.chart-tip')).toBeNull();
    await mouseMove(svg, 240); // 11:27 of the day: the 06:00–12:00 slot, priced 0.50
    expect(q('.hover-line', c)).toBeTruthy();
    const tip = q('.chart-tip', c);
    expect(tip.textContent).toContain('06:00–12:00');
    expect(tip.textContent).toContain('0.50');
    expect(tip.textContent).toContain(tr('{price} CNY/kWh', { price: '0.50' }));
    expect(q('.tip-stage', c).textContent).toBe(STAGE_LABEL.FLAT); // no window covers that hour
    expect(q('.chart-tip').getAttribute('style')).toContain('left');
  })

  it('names the stage of the window under the pointer', async () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    await mouseMove(q('svg', c), 30); // 00:34, inside the charge window
    expect(q('.tip-stage', c).textContent).toBe(STAGE_LABEL.LOW);
  })

  it('forgets the pointer when it leaves the chart', async () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    await mouseMove(q('svg', c), 240);
    expect(q('.chart-tip', c)).toBeTruthy();
    await mouseLeave(q('svg', c));
    expect(c.querySelector('.chart-tip')).toBeNull();
    expect(c.querySelector('.hover-line')).toBeNull();
  })

  it('shows no tip outside the plot', async () => {
    const c = render(<DayStrategyChart prices={prices} segments={segments} />);
    await mouseMove(q('svg', c), 0); // before 00:00
    expect(c.querySelector('.chart-tip')).toBeNull();
  })

  it('keeps the prices inside the plot even when the day has a single price', () => {
    const flat = [
      { timeSlot: '00:00-12:00', priceValue: 0.4 },
      { timeSlot: '12:00-24:00', priceValue: 0.4 },
    ];
    const c = render(<DayStrategyChart prices={flat} segments={[]} />);
    const ticks = qa('.axis-label', c).map((t) => Number(t.textContent));
    expect(ticks.some((v) => Number.isFinite(v))).toBe(true);
    expect(q('.price-line', c).getAttribute('d')).toContain('H');
  })
});
