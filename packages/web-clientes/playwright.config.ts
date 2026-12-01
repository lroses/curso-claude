import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

/** BD exclusiva del e2e: no toca la de desarrollo (`resttek.db`). */
export const E2E_DB = resolve(__dirname, '../api/resttek.e2e.db')

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/artifacts',
  globalSetup: './e2e/global-setup.ts',
  reporter: 'list',
  workers: 1,
  timeout: 180_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4202',
    viewport: { width: 1280, height: 720 },
    video: { mode: 'on', size: { width: 1280, height: 720 } }
  },
  webServer: [
    {
      // Borra la BD del e2e antes de arrancar la API (que la recrea vacía); el seed se carga en global-setup.
      command: `rm -f "${E2E_DB}" && npm run dev:api`,
      cwd: '../..',
      env: { DB_PATH: E2E_DB },
      url: 'http://localhost:3000/health',
      // false: si ya hay una API en :3000 (BD de desarrollo) el e2e falla en vez de usarla. Ciérrala antes.
      reuseExistingServer: false,
      timeout: 60_000
    },
    {
      command: 'npm run start',
      url: 'http://localhost:4202',
      reuseExistingServer: true,
      timeout: 180_000
    }
  ]
})
