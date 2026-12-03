// Copyright (c) 2026 Huawei Technologies Co., Ltd.
// All Rights Reserved.
//
// SPDX-License-Identifier: Apache-2.0

import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The dashboard, served by the server at /dashboard/; the build lands in server/public/dashboard.
export default defineConfig({
  base: '/dashboard/',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  build: { outDir: '../server/public/dashboard', emptyOutDir: true },
  server: { proxy: { '/api': 'http://127.0.0.1:8000', '/health': 'http://127.0.0.1:8000' } },
  // Vitest reads this file; the coverage block is the 95% line gate that
  // `npm test` enforces over the app sources (test files excluded).
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      exclude: ['**/*.test.*', 'test/**', '**/*.json', '**/*.css'],
      reporter: ['html', 'json-summary', 'text'],
      thresholds: { lines: 95 },
    },
  },
})
