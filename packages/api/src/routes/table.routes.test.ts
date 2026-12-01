import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import app from '../app.js'
import { dbConfig } from '@config/database.js'

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-resttek-key'
const token = (role: string, restaurantId: string | null, id = `${role}-id`) =>
    `Bearer ${jwt.sign({ id, role, restaurantId }, JWT_SECRET)}`

const ADMIN = token('admin', null)
const MANAGER_R1 = token('manager', 'r1')
const CAMARERO_R1 = token('camarero', 'r1')
const CAMARERO_R2 = token('camarero', 'r2')
const COCINERO_R1 = token('cocinero', 'r1')
const CLIENTE = token('cliente', null, 'cliente-1')

const base = (restaurantId = 'r1') => `/api/v1/restaurants/${restaurantId}/tables`
const RESERVATION_KEYS = ['reservationCode', 'reservationName', 'reservationPeople', 'reservationTime']

describe('Rutas de mesas y pedidos con mesa (HTTP)', () => {
    beforeAll(async () => {
        await dbConfig.initialize()
        const now = new Date().toISOString()
        for (const id of ['r1', 'r2']) {
            await dbConfig.run(
                `INSERT INTO restaurants (id, name, address, email, phone, owner_first_name, owner_last_name, created_at, updated_at)
                 VALUES (?, ?, 'a', 'e', 'p', 'o', 'l', ?, ?)`,
                [id, id, now, now]
            )
        }
        await dbConfig.run(
            `INSERT INTO dishes (id, name, description, price, category, available, restaurant_id, created_at, updated_at)
             VALUES ('d1', 'Pizza', null, 10, 'principal', 1, 'r1', ?, ?)`,
            [now, now]
        )
    })

    afterAll(async () => {
        await dbConfig.close()
    })

    let mesa1Id: string
    let mesa2Id: string
    let reservationCode: string

    describe('alta y edición (admin)', () => {
        it('POST crea una mesa libre (201)', async () => {
            const res = await request(app).post(base()).set('Authorization', ADMIN)
                .send({ number: 1, description: ' Ventana ', capacity: 4 })
            expect(res.status).toBe(201)
            expect(res.body).toMatchObject({
                restaurantId: 'r1', number: 1, description: 'Ventana', capacity: 4, status: 'libre',
                reservationCode: null, reservationName: null, reservationPeople: null, reservationTime: null
            })
            expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt)
            mesa1Id = res.body.id

            const res2 = await request(app).post(base()).set('Authorization', ADMIN).send({ number: 2, capacity: 2 })
            expect(res2.status).toBe(201)
            expect(res2.body.description).toBeNull()
            mesa2Id = res2.body.id
        })

        it('errores de validación (400) y duplicado (409) con formato { error, message }', async () => {
            const bad = await request(app).post(base()).set('Authorization', ADMIN).send({ number: '3', capacity: 2 })
            expect(bad.status).toBe(400)
            expect(bad.body).toEqual({ error: 'InvalidTableNumberError', message: 'El número de mesa debe ser un entero mayor que 0' })

            const dup = await request(app).post(base()).set('Authorization', ADMIN).send({ number: 1, capacity: 2 })
            expect(dup.status).toBe(409)
            expect(dup.body.error).toBe('DuplicatedTableNumberError')
        })

        it('restaurante inexistente → 404 RestaurantNotFoundError', async () => {
            const res = await request(app).post(base('nope')).set('Authorization', ADMIN).send({ number: 1, capacity: 2 })
            expect(res.status).toBe(404)
            expect(res.body.error).toBe('RestaurantNotFoundError')
        })

        it('PUT edita e ignora status; 404 si la mesa es de otro restaurante', async () => {
            const res = await request(app).put(`${base()}/${mesa2Id}`).set('Authorization', ADMIN)
                .send({ number: 2, description: 'Barra', capacity: 3, status: 'ocupada' })
            expect(res.status).toBe(200)
            expect(res.body).toMatchObject({ description: 'Barra', capacity: 3, status: 'libre' })

            const other = await request(app).put(`${base('r2')}/${mesa2Id}`).set('Authorization', ADMIN)
                .send({ number: 2, capacity: 3 })
            expect(other.status).toBe(404)
            expect(other.body.error).toBe('TableNotFoundError')
        })

        it('manager no puede crear (403 authorize)', async () => {
            const res = await request(app).post(base()).set('Authorization', MANAGER_R1).send({ number: 9, capacity: 2 })
            expect(res.status).toBe(403)
        })

        it('no hay DELETE', async () => {
            const res = await request(app).delete(`${base()}/${mesa1Id}`).set('Authorization', ADMIN)
            expect(res.status).toBe(404)
        })
    })

    describe('control de acceso', () => {
        it('sin token → 401', async () => {
            expect((await request(app).get(base())).status).toBe(401)
        })

        it('cocinero → 403 en todas las rutas', async () => {
            expect((await request(app).get(base()).set('Authorization', COCINERO_R1)).status).toBe(403)
            expect((await request(app).get(`${base()}/${mesa1Id}`).set('Authorization', COCINERO_R1)).status).toBe(403)
            expect((await request(app).patch(`${base()}/${mesa1Id}/status`).set('Authorization', COCINERO_R1).send({ status: 'libre' })).status).toBe(403)
        })

        it('camarero de otro restaurante → 403 Restaurant mismatch', async () => {
            const res = await request(app).get(base()).set('Authorization', CAMARERO_R2)
            expect(res.status).toBe(403)
            expect(res.body).toEqual({ error: 'Forbidden: Restaurant mismatch' })
        })

        it('camarero del restaurante lista con reservation*; cliente sin esas claves', async () => {
            const staff = await request(app).get(base()).set('Authorization', CAMARERO_R1)
            expect(staff.status).toBe(200)
            expect(staff.body.map((t: { number: number }) => t.number)).toEqual([1, 2])
            for (const key of RESERVATION_KEYS) expect(staff.body[0]).toHaveProperty(key)

            const client = await request(app).get(base()).set('Authorization', CLIENTE)
            expect(client.status).toBe(200)
            for (const key of RESERVATION_KEYS) expect(client.body[0]).not.toHaveProperty(key)
        })

        it('lista vacía → 200 []', async () => {
            const res = await request(app).get(base('r2')).set('Authorization', ADMIN)
            expect(res.status).toBe(200)
            expect(res.body).toEqual([])
        })

        it('el cliente no puede ver el detalle ni cambiar estado; el personal no puede ocupar', async () => {
            expect((await request(app).get(`${base()}/${mesa1Id}`).set('Authorization', CLIENTE)).status).toBe(403)
            expect((await request(app).post(`${base()}/occupy`).set('Authorization', CAMARERO_R1).send({ tableId: mesa1Id })).status).toBe(403)
        })
    })

    describe('estado y reservas', () => {
        it('PATCH a reservada genera RT-NNNN (camarero)', async () => {
            const res = await request(app).patch(`${base()}/${mesa1Id}/status`).set('Authorization', CAMARERO_R1)
                .send({ status: 'reservada', reservationName: 'Laura', reservationPeople: 4, reservationTime: '21:00' })
            expect(res.status).toBe(200)
            expect(res.body.reservationCode).toMatch(/^RT-\d{4}$/)
            expect(res.body).toMatchObject({ status: 'reservada', reservationName: 'Laura', reservationPeople: 4, reservationTime: '21:00' })
            reservationCode = res.body.reservationCode
        })

        it('PATCH con estado inválido → 400; hora inválida → 400', async () => {
            const res = await request(app).patch(`${base()}/${mesa2Id}/status`).set('Authorization', MANAGER_R1).send({})
            expect(res.status).toBe(400)
            expect(res.body.error).toBe('InvalidTableStatusError')
            const time = await request(app).patch(`${base()}/${mesa2Id}/status`).set('Authorization', MANAGER_R1)
                .send({ status: 'reservada', reservationTime: '25:00' })
            expect(time.status).toBe(400)
            expect(time.body.error).toBe('InvalidReservationTimeError')
        })

        it('by-reservation devuelve mesa (vista cliente) y reserva', async () => {
            const res = await request(app)
                .get(`${base()}/by-reservation/${encodeURIComponent(reservationCode.toLowerCase())}`)
                .set('Authorization', CLIENTE)
            expect(res.status).toBe(200)
            expect(res.body.reservation).toEqual({ code: reservationCode, name: 'Laura', people: 4, time: '21:00' })
            expect(res.body.table.id).toBe(mesa1Id)
            for (const key of RESERVATION_KEYS) expect(res.body.table).not.toHaveProperty(key)
        })

        it('by-reservation con código desconocido → 404 InvalidReservationCodeError', async () => {
            const res = await request(app).get(`${base()}/by-reservation/RT-0000`).set('Authorization', CLIENTE)
            expect(res.status).toBe(404)
            expect(res.body).toEqual({ error: 'InvalidReservationCodeError', message: 'No encontramos ninguna reserva con ese código' })
        })
    })

    describe('ocupar (cliente)', () => {
        it('sin datos → 400 InvalidOccupyRequestError', async () => {
            const res = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({})
            expect(res.status).toBe(400)
            expect(res.body.error).toBe('InvalidOccupyRequestError')
        })

        it('mesa reservada con tableId → 409', async () => {
            const res = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ tableId: mesa1Id })
            expect(res.status).toBe(409)
            expect(res.body.error).toBe('TableNotAvailableError')
        })

        it('capacidad superada → 400', async () => {
            const res = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ tableId: mesa2Id, people: 4 })
            expect(res.status).toBe(400)
            expect(res.body.error).toBe('TableCapacityExceededError')
        })

        it('ocupa mesa libre (vista cliente) y la segunda vez → 409', async () => {
            const res = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ tableId: mesa2Id, people: 2 })
            expect(res.status).toBe(200)
            expect(res.body.status).toBe('ocupada')
            for (const key of RESERVATION_KEYS) expect(res.body).not.toHaveProperty(key)

            const again = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ tableId: mesa2Id })
            expect(again.status).toBe(409)
        })

        it('ocupa con código de reserva y el código deja de servir', async () => {
            const res = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ reservationCode })
            expect(res.status).toBe(200)
            expect(res.body).toMatchObject({ id: mesa1Id, status: 'ocupada' })

            const again = await request(app).post(`${base()}/occupy`).set('Authorization', CLIENTE).send({ reservationCode })
            expect(again.status).toBe(404)
            expect(again.body.error).toBe('InvalidReservationCodeError')
        })
    })

    describe('pedidos con mesa', () => {
        let orderId: string

        it('POST /orders con mesa ocupada → 201 sin tableNumber', async () => {
            const res = await request(app).post('/api/v1/orders').set('Authorization', CLIENTE)
                .send({ restaurantId: 'r1', tableId: mesa2Id, items: [{ dishId: 'd1', quantity: 2, notes: null }] })
            expect(res.status).toBe(201)
            expect(res.body.tableId).toBe(mesa2Id)
            expect(res.body).not.toHaveProperty('tableNumber')
            orderId = res.body.id
        })

        it('GET /orders/:id, /active y /mine incluyen tableNumber', async () => {
            const one = await request(app).get(`/api/v1/orders/${orderId}`).set('Authorization', CLIENTE)
            expect(one.body).toMatchObject({ tableId: mesa2Id, tableNumber: 2 })

            const active = await request(app).get('/api/v1/orders/active?restaurantId=r1').set('Authorization', CAMARERO_R1)
            expect(active.body.find((o: { id: string }) => o.id === orderId)).toMatchObject({ tableNumber: 2 })

            const mine = await request(app).get('/api/v1/orders/mine').set('Authorization', CLIENTE)
            expect(mine.body[0]).toMatchObject({ tableNumber: 2 })
        })

        it('pedido sin mesa → tableNumber null', async () => {
            const created = await request(app).post('/api/v1/orders').set('Authorization', CLIENTE)
                .send({ restaurantId: 'r1', items: [{ dishId: 'd1', quantity: 1, notes: null }] })
            expect(created.status).toBe(201)
            const res = await request(app).get(`/api/v1/orders/${created.body.id}`).set('Authorization', CLIENTE)
            expect(res.body).toMatchObject({ tableId: null, tableNumber: null })
        })

        it('mesa inexistente → 404; mesa no ocupada → 409 (vía errorHandler)', async () => {
            const missing = await request(app).post('/api/v1/orders').set('Authorization', CLIENTE)
                .send({ restaurantId: 'r1', tableId: 'nope', items: [] })
            expect(missing.status).toBe(404)
            expect(missing.body.error).toBe('TableNotFoundError')

            await request(app).patch(`${base()}/${mesa2Id}/status`).set('Authorization', ADMIN).send({ status: 'libre' })
            const free = await request(app).post('/api/v1/orders').set('Authorization', CLIENTE)
                .send({ restaurantId: 'r1', tableId: mesa2Id, items: [] })
            expect(free.status).toBe(409)
            expect(free.body.error).toBe('TableNotAvailableError')
        })

        it('mesa de otro restaurante → 404', async () => {
            const res = await request(app).post('/api/v1/orders').set('Authorization', CLIENTE)
                .send({ restaurantId: 'r2', tableId: mesa1Id, items: [] })
            expect(res.status).toBe(404)
        })
    })
})
