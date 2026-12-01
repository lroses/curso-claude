import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { SqliteTableRepository } from './table.repository.js'
import { Database } from '@config/database.js'
import type { Table } from '@models/table.model.js'

function buildTable(overrides: Partial<Table>): Table {
    const now = new Date().toISOString()
    return {
        id: 't1',
        restaurantId: 'r1',
        number: 1,
        description: null,
        capacity: 4,
        status: 'libre',
        reservationCode: null,
        reservationName: null,
        reservationPeople: null,
        reservationTime: null,
        createdAt: now,
        updatedAt: now,
        ...overrides
    }
}

describe('SqliteTableRepository (Integration)', () => {
    let db: Database
    let repo: SqliteTableRepository

    beforeAll(async () => {
        process.env.NODE_ENV = 'test'
        db = new Database()
        await db.initialize()
        const now = new Date().toISOString()
        await db.run(
            `INSERT INTO restaurants (id, name, address, email, phone, owner_first_name, owner_last_name, created_at, updated_at)
             VALUES ('r1', 'R1', 'a', 'e', 'p', 'o', 'l', ?, ?)`,
            [now, now]
        )
        repo = new SqliteTableRepository(db)
    })

    afterAll(async () => {
        await db.close()
    })

    it('guarda, busca y actualiza mapeando a camelCase', async () => {
        await repo.save(buildTable({ id: 'a', number: 2, description: 'Ventana' }))
        await repo.save(buildTable({ id: 'b', number: 1, status: 'reservada', reservationCode: 'RT-0042', reservationName: 'Ana', reservationPeople: 2, reservationTime: '20:00' }))

        const b = await repo.findById('b')
        expect(b).toMatchObject({ restaurantId: 'r1', reservationCode: 'RT-0042', reservationPeople: 2, reservationTime: '20:00' })

        await repo.save({ ...b!, capacity: 6 })
        expect((await repo.findById('b'))?.capacity).toBe(6)

        expect((await repo.findByRestaurantId('r1')).map(t => t.number)).toEqual([1, 2])
        expect(await repo.findById('nope')).toBeNull()
    })

    it('existsNumber respeta excludeId y existsReservationCode solo cuenta mesas reservadas', async () => {
        expect(await repo.existsNumber('r1', 2)).toBe(true)
        expect(await repo.existsNumber('r1', 2, 'a')).toBe(false)
        expect(await repo.existsNumber('r1', 99)).toBe(false)
        expect(await repo.existsReservationCode('r1', 'RT-0042')).toBe(true)
        expect(await repo.findByReservationCode('r1', 'RT-0042')).toMatchObject({ id: 'b' })
        expect(await repo.findByReservationCode('r2', 'RT-0042')).toBeNull()
    })

    it('la BD rechaza números duplicados en el mismo restaurante', async () => {
        await expect(repo.save(buildTable({ id: 'dup', number: 2 }))).rejects.toMatchObject({ code: 'SQLITE_CONSTRAINT' })
    })

    it('occupyIfStatus es condicional: solo una de dos ocupaciones concurrentes gana', async () => {
        const results = await Promise.all([repo.occupyIfStatus('a', 'libre'), repo.occupyIfStatus('a', 'libre')])
        expect(results.filter(Boolean)).toHaveLength(1)
        expect((await repo.findById('a'))?.status).toBe('ocupada')
    })

    it('occupyIfStatus desde reservada borra la reserva', async () => {
        expect(await repo.occupyIfStatus('b', 'libre')).toBe(false)
        expect(await repo.occupyIfStatus('b', 'reservada')).toBe(true)
        expect(await repo.findById('b')).toMatchObject({
            status: 'ocupada', reservationCode: null, reservationName: null, reservationPeople: null, reservationTime: null
        })
    })
})
