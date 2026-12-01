import { Database } from '@config/database.js'
import type { Table, TableStatus } from '@models/table.model.js'
import { normalizeTableStatus } from '@models/table.model.js'

interface TableRow {
    id: string
    restaurantId: string
    number: number
    description: string | null
    capacity: number
    status: string
    reservationCode: string | null
    reservationName: string | null
    reservationPeople: number | null
    reservationTime: string | null
    createdAt: string
    updatedAt: string
}

const SELECT_COLUMNS = `id, restaurant_id as restaurantId, number, description, capacity, status,
    reservation_code as reservationCode, reservation_name as reservationName,
    reservation_people as reservationPeople, reservation_time as reservationTime,
    created_at as createdAt, updated_at as updatedAt`

export interface TableRepository {
    findById(id: string): Promise<Table | null>
    findByRestaurantId(restaurantId: string): Promise<Table[]>
    findByReservationCode(restaurantId: string, code: string): Promise<Table | null>
    existsNumber(restaurantId: string, number: number, excludeId?: string): Promise<boolean>
    existsReservationCode(restaurantId: string, code: string): Promise<boolean>
    save(table: Table): Promise<void>
    occupyIfStatus(id: string, expectedStatus: TableStatus): Promise<boolean>
}

export class SqliteTableRepository implements TableRepository {
    constructor(private readonly db: Database) {}

    async findById(id: string): Promise<Table | null> {
        const row = await this.db.get<TableRow>(
            `SELECT ${SELECT_COLUMNS} FROM restaurant_tables WHERE id = ?`,
            [id]
        )
        return row ? this.mapToTable(row) : null
    }

    async findByRestaurantId(restaurantId: string): Promise<Table[]> {
        const rows = await this.db.all<TableRow>(
            `SELECT ${SELECT_COLUMNS} FROM restaurant_tables WHERE restaurant_id = ? ORDER BY number ASC`,
            [restaurantId]
        )
        return rows.map(row => this.mapToTable(row))
    }

    async findByReservationCode(restaurantId: string, code: string): Promise<Table | null> {
        const row = await this.db.get<TableRow>(
            `SELECT ${SELECT_COLUMNS} FROM restaurant_tables
             WHERE restaurant_id = ? AND reservation_code = ? AND status = 'reservada'`,
            [restaurantId, code]
        )
        return row ? this.mapToTable(row) : null
    }

    async existsNumber(restaurantId: string, number: number, excludeId?: string): Promise<boolean> {
        const row = await this.db.get<{ id: string }>(
            'SELECT id FROM restaurant_tables WHERE restaurant_id = ? AND number = ? AND id != ?',
            [restaurantId, number, excludeId ?? '']
        )
        return row !== undefined
    }

    async existsReservationCode(restaurantId: string, code: string): Promise<boolean> {
        const row = await this.db.get<{ id: string }>(
            `SELECT id FROM restaurant_tables
             WHERE restaurant_id = ? AND reservation_code = ? AND status = 'reservada'`,
            [restaurantId, code]
        )
        return row !== undefined
    }

    async save(table: Table): Promise<void> {
        const existing = await this.findById(table.id)
        if (existing) {
            await this.db.run(
                `UPDATE restaurant_tables SET number = ?, description = ?, capacity = ?, status = ?,
                    reservation_code = ?, reservation_name = ?, reservation_people = ?, reservation_time = ?,
                    updated_at = ?
                 WHERE id = ?`,
                [
                    table.number, table.description, table.capacity, table.status,
                    table.reservationCode, table.reservationName, table.reservationPeople, table.reservationTime,
                    table.updatedAt, table.id
                ]
            )
        } else {
            await this.db.run(
                `INSERT INTO restaurant_tables (id, restaurant_id, number, description, capacity, status,
                    reservation_code, reservation_name, reservation_people, reservation_time, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    table.id, table.restaurantId, table.number, table.description, table.capacity, table.status,
                    table.reservationCode, table.reservationName, table.reservationPeople, table.reservationTime,
                    table.createdAt, table.updatedAt
                ]
            )
        }
    }

    async occupyIfStatus(id: string, expectedStatus: TableStatus): Promise<boolean> {
        const result = await this.db.run(
            `UPDATE restaurant_tables
             SET status = 'ocupada', reservation_code = NULL, reservation_name = NULL,
                 reservation_people = NULL, reservation_time = NULL, updated_at = ?
             WHERE id = ? AND status = ?`,
            [new Date().toISOString(), id, expectedStatus]
        )
        return result.changes === 1
    }

    private mapToTable(row: TableRow): Table {
        return {
            id: row.id,
            restaurantId: row.restaurantId,
            number: row.number,
            description: row.description,
            capacity: row.capacity,
            status: normalizeTableStatus(row.status),
            reservationCode: row.reservationCode,
            reservationName: row.reservationName,
            reservationPeople: row.reservationPeople,
            reservationTime: row.reservationTime,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt
        }
    }
}
