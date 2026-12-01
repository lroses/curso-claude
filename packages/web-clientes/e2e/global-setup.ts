import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import { E2E_DB } from '../playwright.config'

/**
 * Carga el seed en la BD del e2e. La API ya está arrancada (Playwright levanta los webServer antes
 * del global setup) y la ha recreado vacía, así que el seed parte siempre de datos deterministas.
 */
export default async function globalSetup(): Promise<void> {
  execSync('npm run seed', {
    cwd: resolve(__dirname, '../../..'),
    env: { ...process.env, DB_PATH: E2E_DB },
    stdio: 'inherit'
  })
}
