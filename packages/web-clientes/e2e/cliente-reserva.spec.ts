import { mkdirSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { API, apiToken, loginUi, pause, saveVideo, shot } from './helpers'

const VIDEO = 'e2e/videos/cliente-reserva.webm'

test.describe('Cliente: entrar con un código de reserva', () => {
  test.beforeEach(() => {
    mkdirSync('e2e/pasos', { recursive: true })
    mkdirSync('e2e/videos', { recursive: true })
  })

  test('valida el código RT-4821 y ocupa la mesa 7', async ({ page, request }) => {
    await loginUi(page, 'cliente2@resttek.com')
    await page.getByRole('link', { name: /Restaurante El Gourmet/ }).click()
    await expect(page).toHaveURL(/\/restaurants\/rest-1\/table$/)

    await page.getByRole('button', { name: 'Tengo una reserva' }).click()
    await expect(page.getByRole('button', { name: 'Tengo una reserva' })).toHaveAttribute('aria-pressed', 'true')

    // Código inexistente: error
    await page.getByLabel('Código de reserva').fill('RT-0000')
    await page.getByRole('button', { name: 'Validar código' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'No encontramos ninguna reserva con ese código' })).toBeVisible()
    await shot(page, '10-codigo-incorrecto')
    await pause(page, 1500)

    // Código válido (en minúsculas: se fuerza a mayúsculas)
    await page.getByLabel('Código de reserva').fill('rt-4821')
    await page.getByRole('button', { name: 'Validar código' }).click()
    const status = page.getByRole('status').filter({ hasText: 'Reserva confirmada' })
    await expect(status).toContainText('Mesa 7')
    await expect(status).toContainText(/Laura.*4 personas.*21:00 h/)
    await shot(page, '11-reserva-confirmada')
    await pause(page, 1500)

    await page.getByRole('button', { name: 'Continuar a la carta' }).click()
    await expect(page).toHaveURL(/\/restaurants\/rest-1$/)
    await expect(page.getByText('Mesa 7').first()).toBeVisible()
    await pause(page, 1500)

    const headers = { Authorization: `Bearer ${await apiToken(request, 'camarero1@resttek.com')}` }
    const tables = await (await request.get(`${API}/restaurants/rest-1/tables`, { headers })).json()
    const mesa7 = tables.find((t: { number: number }) => t.number === 7)
    expect(mesa7.status).toBe('ocupada')
    expect(mesa7.reservationCode).toBeNull()

    await saveVideo(page, VIDEO)
  })
})
