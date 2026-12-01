import type { TableRepository } from '@repositories/table.repository.js'
import type { Table, TableStatus } from '@models/table.model.js'

export class MockTableRepository implements TableRepository {
    tables: Map<string, Table> = new Map()

    async findById(id: string): Promise<Table | null> {
        const table = this.tables.get(id)
        return table ? { ...table } : null
    }

    async findByRestaurantId(restaurantId: string): Promise<Table[]> {
        return Array.from(this.tables.values())
            .filter(t => t.restaurantId === restaurantId)
            .sort((a, b) => a.number - b.number)
            .map(t => ({ ...t }))
    }

    async findByReservationCode(restaurantId: string, code: string): Promise<Table | null> {
        const table = Array.from(this.tables.values()).find(
            t => t.restaurantId === restaurantId && t.reservationCode === code && t.status === 'reservada'
        )
        return table ? { ...table } : null
    }

    async existsNumber(restaurantId: string, number: number, excludeId?: string): Promise<boolean> {
        return Array.from(this.tables.values()).some(
            t => t.restaurantId === restaurantId && t.number === number && t.id !== excludeId
        )
    }

    async existsReservationCode(restaurantId: string, code: string): Promise<boolean> {
        return (await this.findByReservationCode(restaurantId, code)) !== null
    }

    async save(table: Table): Promise<void> {
        this.tables.set(table.id, { ...table })
    }

    async occupyIfStatus(id: string, expectedStatus: TableStatus): Promise<boolean> {
        const table = this.tables.get(id)
        if (!table || table.status !== expectedStatus) return false
        this.tables.set(id, {
            ...table,
            status: 'ocupada',
            reservationCode: null,
            reservationName: null,
            reservationPeople: null,
            reservationTime: null,
            updatedAt: new Date().toISOString()
        })
        return true
    }
}
