import { describe, it, expect, beforeEach } from 'vitest'
import { TableService, generateReservationCode } from './table.service.js'
import { normalizeTableStatus } from '@models/table.model.js'
import type { Table } from '@models/table.model.js'
import { MockTableRepository } from '@repositories/mocks/MockTableRepository.js'
import { MockRestaurantRepository } from '@repositories/mocks/MockRestaurantRepository.js'
import {
    DuplicatedTableNumberError,
    InvalidOccupyRequestError,
    InvalidPartySizeError,
    InvalidReservationCodeError,
    InvalidReservationNameError,
    InvalidReservationTimeError,
    InvalidTableCapacityError,
    InvalidTableNumberError,
    InvalidTableStatusError,
    RestaurantNotFoundError,
    TableCapacityExceededError,
    TableNotAvailableError,
    TableNotFoundError
} from '@errors/DomainErrors.js'

const RESTAURANT = 'rest-1'
const OTHER_RESTAURANT = 'rest-2'

function buildTable(overrides: Partial<Table> = {}): Table {
    const now = new Date().toISOString()
    return {
        id: 't1',
        restaurantId: RESTAURANT,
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

describe('normalizeTableStatus', () => {
    it('acepta estados válidos normalizando mayúsculas y espacios', () => {
        expect(normalizeTableStatus(' Libre ')).toBe('libre')
        expect(normalizeTableStatus('OCUPADA')).toBe('ocupada')
        expect(normalizeTableStatus('reservada')).toBe('reservada')
    })

    it('lanza InvalidTableStatusError para estados inválidos o ausentes', () => {
        expect(() => normalizeTableStatus('rota')).toThrow(InvalidTableStatusError)
        expect(() => normalizeTableStatus(undefined)).toThrow(InvalidTableStatusError)
        expect(() => normalizeTableStatus('rota')).toThrow('Debe ser uno de: libre, ocupada, reservada')
    })
})

describe('generateReservationCode', () => {
    it('genera RT- más 4 dígitos', () => {
        for (let i = 0; i < 50; i++) {
            expect(generateReservationCode()).toMatch(/^RT-\d{4}$/)
        }
    })
})

describe('TableService', () => {
    let tables: MockTableRepository
    let restaurants: MockRestaurantRepository
    let service: TableService

    beforeEach(async () => {
        tables = new MockTableRepository()
        restaurants = new MockRestaurantRepository()
        for (const id of [RESTAURANT, OTHER_RESTAURANT]) {
            await restaurants.save({
                id,
                name: id,
                address: 'Calle 1',
                email: 'a@b.com',
                phone: '600000000',
                ownerFirstName: 'A',
                ownerLastName: 'B',
                logoUrl: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            } as never)
        }
        service = new TableService(tables, restaurants)
    })

    describe('create', () => {
        it('crea una mesa libre con description recortada', async () => {
            const table = await service.create(RESTAURANT, { number: 5, description: '  Ventana  ', capacity: 6 })
            expect(table.status).toBe('libre')
            expect(table.description).toBe('Ventana')
            expect(table.reservationCode).toBeNull()
            expect(table.id).toMatch(/^[0-9a-f-]{36}$/)
            expect(await tables.findById(table.id)).not.toBeNull()
        })

        it('description vacía u omitida → null', async () => {
            expect((await service.create(RESTAURANT, { number: 1, description: '   ', capacity: 2 })).description).toBeNull()
            expect((await service.create(RESTAURANT, { number: 2, capacity: 2 })).description).toBeNull()
        })

        it('rechaza number/capacity no enteros, <= 0 o strings', async () => {
            await expect(service.create(RESTAURANT, { number: 0, capacity: 2 })).rejects.toThrow(InvalidTableNumberError)
            await expect(service.create(RESTAURANT, { number: '3', capacity: 2 })).rejects.toThrow(InvalidTableNumberError)
            await expect(service.create(RESTAURANT, { number: 1.5, capacity: 2 })).rejects.toThrow(InvalidTableNumberError)
            await expect(service.create(RESTAURANT, { number: 1, capacity: -1 })).rejects.toThrow(InvalidTableCapacityError)
            await expect(service.create(RESTAURANT, { number: 1, capacity: '4' })).rejects.toThrow(InvalidTableCapacityError)
        })

        it('rechaza número duplicado en el mismo restaurante pero no en otro', async () => {
            await service.create(RESTAURANT, { number: 1, capacity: 2 })
            await expect(service.create(RESTAURANT, { number: 1, capacity: 4 })).rejects.toThrow(DuplicatedTableNumberError)
            await expect(service.create(OTHER_RESTAURANT, { number: 1, capacity: 4 })).resolves.toBeDefined()
        })

        it('lanza RestaurantNotFoundError si el restaurante no existe', async () => {
            await expect(service.create('nope', { number: 1, capacity: 2 })).rejects.toThrow(RestaurantNotFoundError)
        })
    })

    describe('update', () => {
        it('reemplaza number, description y capacity sin cambiar el estado', async () => {
            await tables.save(buildTable({ status: 'reservada', reservationCode: 'RT-0001', description: 'x' }))
            const updated = await service.update(RESTAURANT, 't1', { number: 9, capacity: 8 })
            expect(updated.number).toBe(9)
            expect(updated.capacity).toBe(8)
            expect(updated.description).toBeNull()
            expect(updated.status).toBe('reservada')
            expect(updated.reservationCode).toBe('RT-0001')
        })

        it('permite mantener su propio número y rechaza el de otra mesa', async () => {
            await tables.save(buildTable())
            await tables.save(buildTable({ id: 't2', number: 2 }))
            await expect(service.update(RESTAURANT, 't1', { number: 1, capacity: 2 })).resolves.toBeDefined()
            await expect(service.update(RESTAURANT, 't1', { number: 2, capacity: 2 })).rejects.toThrow(DuplicatedTableNumberError)
        })

        it('mesa inexistente o de otro restaurante → TableNotFoundError', async () => {
            await tables.save(buildTable({ restaurantId: OTHER_RESTAURANT }))
            await expect(service.update(RESTAURANT, 't1', { number: 1, capacity: 2 })).rejects.toThrow(TableNotFoundError)
            await expect(service.update(RESTAURANT, 'nope', { number: 1, capacity: 2 })).rejects.toThrow(TableNotFoundError)
        })
    })

    describe('findByRestaurantId / findById', () => {
        it('lista ordenada por número y [] si no hay mesas', async () => {
            expect(await service.findByRestaurantId(OTHER_RESTAURANT)).toEqual([])
            await tables.save(buildTable({ id: 'a', number: 3 }))
            await tables.save(buildTable({ id: 'b', number: 1 }))
            expect((await service.findByRestaurantId(RESTAURANT)).map(t => t.number)).toEqual([1, 3])
        })

        it('findById de otro restaurante → TableNotFoundError', async () => {
            await tables.save(buildTable({ restaurantId: OTHER_RESTAURANT }))
            await expect(service.findById(RESTAURANT, 't1')).rejects.toThrow(TableNotFoundError)
            await expect(service.findById(OTHER_RESTAURANT, 't1')).resolves.toMatchObject({ id: 't1' })
        })
    })

    describe('changeStatus', () => {
        beforeEach(async () => {
            await tables.save(buildTable())
        })

        it('a reservada genera código y guarda los datos', async () => {
            const table = await service.changeStatus(RESTAURANT, 't1', {
                status: 'reservada', reservationName: '  Marta  ', reservationPeople: 4, reservationTime: '20:30'
            })
            expect(table.status).toBe('reservada')
            expect(table.reservationCode).toMatch(/^RT-\d{4}$/)
            expect(table.reservationName).toBe('Marta')
            expect(table.reservationPeople).toBe(4)
            expect(table.reservationTime).toBe('20:30')
        })

        it('a reservada sin datos → datos a null', async () => {
            const table = await service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: '' })
            expect(table.reservationCode).toMatch(/^RT-\d{4}$/)
            expect(table.reservationName).toBeNull()
            expect(table.reservationPeople).toBeNull()
            expect(table.reservationTime).toBeNull()
        })

        it('si ya estaba reservada conserva el código y actualiza los datos', async () => {
            const first = await service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: 'A' })
            const second = await service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: 'B' })
            expect(second.reservationCode).toBe(first.reservationCode)
            expect(second.reservationName).toBe('B')
        })

        it('reintenta si el código generado ya existe en el restaurante', async () => {
            await tables.save(buildTable({ id: 't2', number: 2, status: 'reservada', reservationCode: 'RT-1111' }))
            const codes = ['RT-1111', 'RT-2222']
            service = new TableService(tables, restaurants, () => codes.shift() ?? 'RT-9999')
            const table = await service.changeStatus(RESTAURANT, 't1', { status: 'reservada' })
            expect(table.reservationCode).toBe('RT-2222')
        })

        it('a libre u ocupada borra código y datos e ignora reservation* del body', async () => {
            await service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: 'A', reservationPeople: 2 })
            const libre = await service.changeStatus(RESTAURANT, 't1', { status: 'libre', reservationName: 'X' })
            expect(libre).toMatchObject({
                status: 'libre', reservationCode: null, reservationName: null, reservationPeople: null, reservationTime: null
            })
            const ocupada = await service.changeStatus(RESTAURANT, 't1', { status: 'ocupada' })
            expect(ocupada.status).toBe('ocupada')
        })

        it('libre → libre es idempotente', async () => {
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'libre' })).resolves.toMatchObject({ status: 'libre' })
        })

        it('valida estado, nombre, personas y hora', async () => {
            await expect(service.changeStatus(RESTAURANT, 't1', { status: undefined })).rejects.toThrow(InvalidTableStatusError)
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'rota' })).rejects.toThrow(InvalidTableStatusError)
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: 'x'.repeat(61) }))
                .rejects.toThrow(InvalidReservationNameError)
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationName: 'x'.repeat(60) }))
                .resolves.toBeDefined()
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationPeople: 0 }))
                .rejects.toThrow(InvalidPartySizeError)
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationPeople: 5 }))
                .rejects.toThrow(TableCapacityExceededError)
            for (const time of ['24:00', '9:00', '12:60', 'abc', 1230]) {
                await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationTime: time }))
                    .rejects.toThrow(InvalidReservationTimeError)
            }
            await expect(service.changeStatus(RESTAURANT, 't1', { status: 'reservada', reservationTime: '23:59' }))
                .resolves.toBeDefined()
        })

        it('mesa de otro restaurante → TableNotFoundError', async () => {
            await expect(service.changeStatus(OTHER_RESTAURANT, 't1', { status: 'libre' })).rejects.toThrow(TableNotFoundError)
        })
    })

    describe('getReservation', () => {
        it('devuelve mesa y reserva (código insensible a mayúsculas y espacios)', async () => {
            await tables.save(buildTable({
                status: 'reservada', reservationCode: 'RT-4821', reservationName: 'Laura', reservationPeople: 4, reservationTime: '21:00'
            }))
            const result = await service.getReservation(RESTAURANT, ' rt-4821 ')
            expect(result.table.id).toBe('t1')
            expect(result.reservation).toEqual({ code: 'RT-4821', name: 'Laura', people: 4, time: '21:00' })
        })

        it('código inexistente, de otro restaurante o mesa no reservada → InvalidReservationCodeError', async () => {
            await tables.save(buildTable({ status: 'ocupada', reservationCode: 'RT-0001' }))
            await tables.save(buildTable({ id: 't2', number: 2, restaurantId: OTHER_RESTAURANT, status: 'reservada', reservationCode: 'RT-0002' }))
            await expect(service.getReservation(RESTAURANT, 'RT-9999')).rejects.toThrow(InvalidReservationCodeError)
            await expect(service.getReservation(RESTAURANT, 'RT-0001')).rejects.toThrow(InvalidReservationCodeError)
            await expect(service.getReservation(RESTAURANT, 'RT-0002')).rejects.toThrow(InvalidReservationCodeError)
        })
    })

    describe('occupy', () => {
        beforeEach(async () => {
            await tables.save(buildTable({ id: 'libre', number: 1, capacity: 4 }))
            await tables.save(buildTable({ id: 'ocupada', number: 2, status: 'ocupada' }))
            await tables.save(buildTable({
                id: 'reservada', number: 3, status: 'reservada', reservationCode: 'RT-4821', reservationName: 'Laura'
            }))
        })

        it('ocupa una mesa libre con tableId (people opcional)', async () => {
            const table = await service.occupy(RESTAURANT, { tableId: 'libre' })
            expect(table.status).toBe('ocupada')
        })

        it('ocupa una mesa libre con people <= capacidad', async () => {
            await expect(service.occupy(RESTAURANT, { tableId: 'libre', people: 4 })).resolves.toMatchObject({ status: 'ocupada' })
        })

        it('valida people', async () => {
            await expect(service.occupy(RESTAURANT, { tableId: 'libre', people: 0 })).rejects.toThrow(InvalidPartySizeError)
            await expect(service.occupy(RESTAURANT, { tableId: 'libre', people: '2' })).rejects.toThrow(InvalidPartySizeError)
            await expect(service.occupy(RESTAURANT, { tableId: 'libre', people: 5 })).rejects.toThrow(TableCapacityExceededError)
        })

        it('mesa ocupada o reservada con tableId → TableNotAvailableError', async () => {
            await expect(service.occupy(RESTAURANT, { tableId: 'ocupada' })).rejects.toThrow(TableNotAvailableError)
            await expect(service.occupy(RESTAURANT, { tableId: 'reservada' })).rejects.toThrow(TableNotAvailableError)
        })

        it('segunda ocupación de la misma mesa → TableNotAvailableError', async () => {
            await service.occupy(RESTAURANT, { tableId: 'libre' })
            await expect(service.occupy(RESTAURANT, { tableId: 'libre' })).rejects.toThrow(TableNotAvailableError)
        })

        it('mesa inexistente o de otro restaurante → TableNotFoundError', async () => {
            await expect(service.occupy(RESTAURANT, { tableId: 'nope' })).rejects.toThrow(TableNotFoundError)
            await expect(service.occupy(OTHER_RESTAURANT, { tableId: 'libre' })).rejects.toThrow(TableNotFoundError)
        })

        it('con reservationCode ocupa la mesa reservada, borra la reserva e ignora tableId/people', async () => {
            const table = await service.occupy(RESTAURANT, { reservationCode: 'rt-4821', tableId: 'libre', people: 99 })
            expect(table.id).toBe('reservada')
            expect(table).toMatchObject({ status: 'ocupada', reservationCode: null, reservationName: null })
            expect((await tables.findById('libre'))?.status).toBe('libre')
        })

        it('código inexistente → InvalidReservationCodeError', async () => {
            await expect(service.occupy(RESTAURANT, { reservationCode: 'RT-0000' })).rejects.toThrow(InvalidReservationCodeError)
        })

        it('sin tableId ni reservationCode → InvalidOccupyRequestError', async () => {
            await expect(service.occupy(RESTAURANT, {})).rejects.toThrow(InvalidOccupyRequestError)
            await expect(service.occupy(RESTAURANT, { reservationCode: '  ' })).rejects.toThrow(InvalidOccupyRequestError)
        })

        it('restaurante inexistente → RestaurantNotFoundError', async () => {
            await expect(service.occupy('nope', { tableId: 'libre' })).rejects.toThrow(RestaurantNotFoundError)
        })
    })
})
