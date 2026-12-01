import { mkdirSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { API, apiToken, loginUi, pause, saveVideo, shot } from './helpers'

const VIDEO = 'e2e/videos/cliente-mesa-y-pedido.webm'

test.describe('Cliente: elegir mesa y hacer un pedido', () => {
  test.beforeEach(() => {
    mkdirSync('e2e/pasos', { recursive: true })
    mkdirSync('e2e/videos', { recursive: true })
  })

  test('flujo completo grabado en vídeo', async ({ page, request }) => {
    // 1. Login como cliente
    await loginUi(page, 'cliente1@resttek.com')
    await expect(page.getByRole('heading', { level: 1, name: 'Restaurantes' })).toBeVisible()
    await pause(page)

    // 2. Abrir Restaurante El Gourmet
    await page.getByRole('link', { name: /Restaurante El Gourmet/ }).click()

    // 3. Pantalla de mesas: no se llega a la carta sin mesa
    await expect(page).toHaveURL(/\/restaurants\/rest-1\/table$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Restaurante El Gourmet' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Elegir una mesa libre' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Continuar a la carta' })).toBeDisabled()
    await shot(page, '01-plano-de-mesas')
    await pause(page, 1500)

    // 4. Filtrar por 5 personas: solo queda la mesa 5
    await page.getByRole('button', { name: '5', exact: true }).click()
    await expect(page.getByText('1 mesa libre para 5 personas')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mesa 8, 8 personas, Ocupada' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Mesa 12, 6 personas, Reservada' })).toBeDisabled()
    await shot(page, '02-filtro-5-personas')
    await pause(page, 1500)

    // 5. Elegir la mesa 5 y continuar
    await page.getByRole('button', { name: 'Mesa 5, 6 personas, Libre' }).click()
    await expect(page.getByText('Hasta 6 personas')).toBeVisible()
    await expect(page.getByText('Mesa 5', { exact: true }).first()).toBeVisible()
    await shot(page, '03-mesa-5-elegida')
    await pause(page, 1500)
    await page.getByRole('button', { name: 'Continuar a la carta' }).click()

    // 6. Carta con «Mesa 5» en la cabecera
    await expect(page).toHaveURL(/\/restaurants\/rest-1$/)
    await expect(page.getByText('Mesa 5').first()).toBeVisible()
    await shot(page, '04-carta-con-mesa')
    await pause(page)

    // 7. Añadir 2 × Pizza Margarita y 1 × Refresco de Cola, y abrir el carrito
    const pizza = page.locator('.dish-card', { hasText: 'Pizza Margarita' })
    await pizza.getByRole('button', { name: '+' }).click()
    await pizza.getByRole('button', { name: '+' }).click()
    await pizza.getByRole('button', { name: 'Añadir' }).click()
    await pause(page, 600)
    const cola = page.locator('.dish-card', { hasText: 'Refresco de Cola' })
    await cola.getByRole('button', { name: '+' }).click()
    await cola.getByRole('button', { name: 'Añadir' }).click()
    await expect(page.getByText('Pizza Margarita x2')).toBeVisible()
    await expect(page.getByText('Refresco de Cola x1')).toBeVisible()
    await pause(page)
    await page.locator('a.cart-btn').click()
    await expect(page).toHaveURL(/\/cart$/)
    await shot(page, '05-carrito')
    await pause(page, 1200)
    await page.getByRole('button', { name: 'Confirmar pedido' }).click()

    // 8. Detalle del pedido con «Mesa 5» y las líneas
    await expect(page).toHaveURL(/\/orders\/[\w-]+$/)
    await expect(page.getByText('Mesa 5').first()).toBeVisible()
    await expect(page.getByText('Pizza Margarita').first()).toBeVisible()
    await expect(page.getByText('Refresco de Cola').first()).toBeVisible()
    await shot(page, '06-detalle-pedido')
    await pause(page, 2000)

    // Comprobación contra la API como camarero: mesa 5 ocupada y pedido activo con tableNumber 5
    const orderId = page.url().split('/').pop()!
    const headers = { Authorization: `Bearer ${await apiToken(request, 'camarero1@resttek.com')}` }

    const tables = await (await request.get(`${API}/restaurants/rest-1/tables`, { headers })).json()
    expect(tables.find((t: { number: number }) => t.number === 5).status).toBe('ocupada')

    const active = await (await request.get(`${API}/orders/active?restaurantId=rest-1`, { headers })).json()
    const order = active.find((o: { id: string }) => o.id === orderId)
    expect(order.tableNumber).toBe(5)

    await saveVideo(page, VIDEO)
  })
})
