// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // The save-strategy services open DB_PATH when imported; the tests point it at memory.
    setupFiles: ['./test/save-strategy/setup.ts'],
    // Line coverage gate over the server sources; enforced by `npm test`.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['**/*.json', '**/*.css'],
      reporter: ['html', 'json-summary', 'text'],
      thresholds: { lines: 95 },
    },
  },
})
