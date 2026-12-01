import { describe, it, expect, beforeEach } from 'vitest'
import { OrderService } from './order.service.js'
import { MockOrderRepository } from '@repositories/mocks/MockOrderRepository.js'
import type { Order } from '@models/order.model.js'
import { OrderNotFoundError, InvalidOrderStatusError, TableNotFoundError, TableNotAvailableError } from '@errors/DomainErrors.js'
import { MockTableRepository } from '@repositories/mocks/MockTableRepository.js'

describe('OrderService.updateItemStatus', () => {
    let repo: MockOrderRepository
    let service: OrderService
    let testOrder: Order

    beforeEach(async () => {
        repo = new MockOrderRepository()
        service = new OrderService(repo)

        testOrder = {
            id: 'order-1',
            restaurantId: 'rest-1',
            tableId: null,
            clientId: null,
            createdAt: new Date(),
            items: [
                { id: 'item-1', dishId: 'dish-1', quantity: 1, notes: null, status: 'pendiente' }
            ]
        }
        await repo.create(testOrder)
    })

    it('should update the status of an item successfully', async () => {
        await service.updateItemStatus('order-1', 'item-1', 'preparando')
        const updatedItem = testOrder.items[0]!
        expect(updatedItem.status).toBe('preparando')
    })

    it('should throw an error if the order does not exist', async () => {
        await expect(service.updateItemStatus('order-bad', 'item-1', 'preparando'))
            .rejects.toThrow(OrderNotFoundError)
    })

    it('should throw an error if the item does not exist inside the order', async () => {
        await expect(service.updateItemStatus('order-1', 'item-bad', 'preparando'))
            .rejects.toThrow(OrderNotFoundError)
    })

    it('should throw DomainError if status is invalid', async () => {
        await expect(service.updateItemStatus('order-1', 'item-1', 'invalid-status'))
            .rejects.toThrow(InvalidOrderStatusError)
    })
})

describe('OrderService.create con mesa', () => {
    const now = new Date().toISOString()
    const baseTable = {
        id: 'table-1', restaurantId: 'rest-1', number: 2, description: null, capacity: 2,
        reservationCode: null, reservationName: null, reservationPeople: null, reservationTime: null,
        createdAt: now, updatedAt: now
    }
    const items = [{ dishId: 'dish-1', quantity: 2, notes: null }]

    let orders: MockOrderRepository
    let tables: MockTableRepository
    let service: OrderService

    beforeEach(async () => {
        orders = new MockOrderRepository()
        tables = new MockTableRepository()
        service = new OrderService(orders, tables)
        await tables.save({ ...baseTable, status: 'ocupada' })
        await tables.save({ ...baseTable, id: 'table-libre', number: 3, status: 'libre' })
    })

    it('crea el pedido si la mesa está ocupada y es del restaurante (N unidades → N líneas)', async () => {
        const order = await service.create({ restaurantId: 'rest-1', tableId: 'table-1', clientId: 'c1', items })
        expect(order.tableId).toBe('table-1')
        expect(order.items).toHaveLength(2)
    })

    it('mesa inexistente o de otro restaurante → TableNotFoundError', async () => {
        await expect(service.create({ restaurantId: 'rest-1', tableId: 'nope', clientId: null, items }))
            .rejects.toThrow(TableNotFoundError)
        await expect(service.create({ restaurantId: 'rest-2', tableId: 'table-1', clientId: null, items }))
            .rejects.toThrow(TableNotFoundError)
    })

    it('mesa no ocupada → TableNotAvailableError', async () => {
        await expect(service.create({ restaurantId: 'rest-1', tableId: 'table-libre', clientId: null, items }))
            .rejects.toThrow(TableNotAvailableError)
        expect(orders.orders).toHaveLength(0)
    })

    it('sin tableId no valida mesa', async () => {
        await expect(service.create({ restaurantId: 'rest-1', tableId: null, clientId: null, items })).resolves.toBeDefined()
    })
})
