import { existsSync, readFileSync, statSync } from 'node:fs'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const API = 'http://localhost:3000/api/v1'
export const PAUSE_MS = 900

export const pause = (page: Page, ms = PAUSE_MS) => page.waitForTimeout(ms)

export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `e2e/pasos/${name}.png` })
}

/** Inicia sesión por la interfaz (la contraseña de cada usuario seed es su email). */
export async function loginUi(page: Page, email: string): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(email)
  await pause(page, 600)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL(/\/restaurants$/)
}

/** Token de un usuario seed, para comprobar el estado final contra la API. */
export async function apiToken(request: APIRequestContext, email: string): Promise<string> {
  const res = await request.post(`${API}/auth/login`, { data: { email, password: email } })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).token
}

/** Guarda el vídeo de la página y comprueba que existe, pesa y es WebM. */
export async function saveVideo(page: Page, path: string): Promise<void> {
  await page.close()
  await page.video()?.saveAs(path)
  expect(existsSync(path)).toBe(true)
  expect(statSync(path).size).toBeGreaterThan(50_000)
  expect([...readFileSync(path).subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]) // cabecera WebM
}
