import { defineConfig } from '@playwright/test'

// @types/node is not installed; this config runs in Node, where `process` exists.
const isCI = Boolean((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI)

export default defineConfig({
  testDir: './e2e',
  // One worker: with several Chromiums opening at once on Windows, the first request of some of them
  // stalls for 10-20 s (seen with vite preview and with a plain static server), which times tests out.
  // The whole suite takes under 30 s serially. The stall is not explained (a dev-machine quirk, not an app issue):
  // CI is another environment and may raise this (e.g. `isCI ? undefined : 1`) once it is seen to be stable there.
  workers: 1,
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !isCI,
  },
})
