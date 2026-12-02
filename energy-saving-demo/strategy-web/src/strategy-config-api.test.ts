// @vitest-environment jsdom
// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

// The API wrapper of the page: every endpoint, the JSON body it sends, and how a refused answer becomes an Error.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import strategyConfigApi from './services/strategy-config-api';
import { API } from './services/base';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });

let fetchMock: ReturnType<typeof vi.fn>;
const lastCall = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, RequestInit | undefined];

beforeEach(() => {
  fetchMock = vi.fn(async () => json({}));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('the configuration', () => {
  it('reads the battery schedule and the slot length', async () => {
    fetchMock.mockResolvedValueOnce(json({ standby_duration: 120, discharge_duration: 60, price_granularity: 0.5 }));
    await expect(strategyConfigApi.getConfig()).resolves.toEqual({ standby_duration: 120, discharge_duration: 60, price_granularity: 0.5 });
    expect(lastCall()[0]).toBe(`${API}/config`);
    expect(lastCall()[1]?.method).toBeUndefined();
  });

  it('saves only the fields it is given, as JSON', async () => {
    await strategyConfigApi.saveConfig({ standby_duration: 90 });
    const [url, init] = lastCall();
    expect(url).toBe('/api/config');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init?.body))).toEqual({ standby_duration: 90 });
  });

  it('reports the message of the server for a refused save', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'the duration is too long' }, { status: 400 }));
    await expect(strategyConfigApi.saveConfig({ standby_duration: 9999 })).rejects.toThrow('the duration is too long');
  });
});

describe('the network elements', () => {
  it('lists them', async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: 1, name: 'ZZ-Site-001', generationMode: 'Fixed' }]));
    await expect(strategyConfigApi.listNetworkElements()).resolves.toEqual([{ id: 1, name: 'ZZ-Site-001', generationMode: 'Fixed' }]);
    expect(lastCall()[0]).toBe('/api/network-elements');
  });

  it('adds one, with the threshold of a fixed element', async () => {
    await strategyConfigApi.addNetworkElement({ name: 'ZZ-1', generationMode: 'Fixed', dischargeThreshold: 80 });
    expect(lastCall()[0]).toBe('/api/network-elements');
    expect(lastCall()[1]?.method).toBe('POST');
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ name: 'ZZ-1', generationMode: 'Fixed', dischargeThreshold: 80 });
  });

  it('adds a dynamic one with its backup duration', async () => {
    await strategyConfigApi.addNetworkElement({ name: 'ZZ-2', generationMode: 'Dynamic', targetDuration: 120 });
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ name: 'ZZ-2', generationMode: 'Dynamic', targetDuration: 120 });
  });

  it('deletes one and reports a refused deletion', async () => {
    await strategyConfigApi.deleteNetworkElement(4);
    expect(lastCall()[0]).toBe('/api/network-elements/4');
    expect(lastCall()[1]?.method).toBe('DELETE');

    fetchMock.mockResolvedValueOnce(json({ message: 'the element is in use' }, { status: 409 }));
    await expect(strategyConfigApi.deleteNetworkElement(4)).rejects.toThrow('the element is in use');
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 500 }));
    await expect(strategyConfigApi.deleteNetworkElement(4)).rejects.toThrow('Request failed (500)');
  });
});

describe('the prices and the strategy', () => {
  it('uploads the price file as a form field', async () => {
    await strategyConfigApi.importPrices(new File(['x'], 'prices.xlsx'));
    const [url, init] = lastCall();
    expect(url).toBe('/api/price/import');
    expect(init?.method).toBe('POST');
    const form = init?.body as FormData;
    expect((form.get('file') as File).name).toBe('prices.xlsx');
  });

  it('reads the latest prices and the latest strategy', async () => {
    await strategyConfigApi.listPrices();
    expect(lastCall()[0]).toBe('/api/price/latest');
    await strategyConfigApi.listStrategies();
    expect(lastCall()[0]).toBe('/api/strategy/latest');
  });

  it('regenerates the strategy from the latest batch', async () => {
    fetchMock.mockResolvedValueOnce(json({ batchId: 7, notExecuted: ['2026-03-05'], warnings: ['one day was skipped'] }));
    await expect(strategyConfigApi.generateStrategy()).resolves.toEqual({ batchId: 7, notExecuted: ['2026-03-05'], warnings: ['one day was skipped'] });
    expect(lastCall()[0]).toBe('/api/strategy/generate');
    expect(lastCall()[1]?.method).toBe('POST');
  });

  it('reports a refused regeneration', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'no prices imported' }, { status: 409 }));
    await expect(strategyConfigApi.generateStrategy()).rejects.toThrow('no prices imported');
  });
});

describe('the Deployment export', () => {
  const exportResponse = (headers: Record<string, string>) =>
    new Response('workbook', { status: 200, headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ...headers } });

  it('sends the template and the date that fills the empty sheets', async () => {
    fetchMock.mockResolvedValueOnce(exportResponse({}));
    await strategyConfigApi.exportDeployment('day', '2026-03-04');
    expect(lastCall()[0]).toBe('/api/strategy/export');
    expect(lastCall()[1]?.method).toBe('POST');
    expect(JSON.parse(String(lastCall()[1]?.body))).toEqual({ template: 'day', applyDateToEmpty: '2026-03-04' });
  });

  it('reads the summary and the Chinese file name from the headers', async () => {
    const summary = { filled: ['星期一'], empty: ['星期二', '星期三'] };
    fetchMock.mockResolvedValueOnce(
      exportResponse({
        'X-Export-Summary': encodeURIComponent(JSON.stringify(summary)),
        'Content-Disposition': `attachment; filename="strategy.xlsx"; filename*=UTF-8''${encodeURIComponent('策略.xlsx')}`,
      })
    );
    const result = await strategyConfigApi.exportDeployment('day');
    expect(result.summary).toEqual(summary);
    expect(result.filename).toBe('策略.xlsx');
    expect(result.blob.size).toBe('workbook'.length); // the workbook itself comes back as a file to download
  });

  it('falls back to the ASCII name, then to a plain one, and to an empty summary', async () => {
    fetchMock.mockResolvedValueOnce(exportResponse({ 'Content-Disposition': 'attachment; filename="strategy-day.xlsx"' }));
    await expect(strategyConfigApi.exportDeployment('day')).resolves.toMatchObject({ filename: 'strategy-day.xlsx', summary: { filled: [], empty: [] } });
    fetchMock.mockResolvedValueOnce(exportResponse({}));
    await expect(strategyConfigApi.exportDeployment('month')).resolves.toMatchObject({ filename: 'strategy-month.xlsx' });
  });

  it('keeps the download when the summary header is not readable', async () => {
    fetchMock.mockResolvedValueOnce(exportResponse({ 'X-Export-Summary': '%5Bnot-json' }));
    await expect(strategyConfigApi.exportDeployment('day')).resolves.toMatchObject({ summary: { filled: [], empty: [] } });
  });

  it('reports a refused export', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'no strategy to export' }, { status: 409 }));
    await expect(strategyConfigApi.exportDeployment('day')).rejects.toThrow('no strategy to export');
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 500 }));
    await expect(strategyConfigApi.exportDeployment('day')).rejects.toThrow('Request failed (500)');
  });

  it('links to the CSV of the latest strategy', () => {
    expect(strategyConfigApi.exportCsvUrl()).toBe('/api/strategy/export.csv');
  });
});
