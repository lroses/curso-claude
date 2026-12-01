import { randomInt, randomUUID } from 'crypto'
import type { Table } from '@models/table.model.js'
import { normalizeReservationCode, normalizeTableStatus } from '@models/table.model.js'
import type { TableRepository } from '@repositories/table.repository.js'
import type { RestaurantRepository } from '@repositories/restaurant.repository.js'
import {
    DuplicatedTableNumberError,
    InvalidOccupyRequestError,
    InvalidPartySizeError,
    InvalidReservationCodeError,
    InvalidReservationNameError,
    InvalidReservationTimeError,
    InvalidTableCapacityError,
    InvalidTableNumberError,
    RestaurantNotFoundError,
    TableCapacityExceededError,
    TableNotAvailableError,
    TableNotFoundError
} from '@errors/DomainErrors.js'

export interface TableDataDTO {
    number: unknown
    description?: unknown
    capacity: unknown
}

export interface ChangeTableStatusDTO {
    status: unknown
    reservationName?: unknown
    reservationPeople?: unknown
    reservationTime?: unknown
}

export interface OccupyTableDTO {
    tableId?: unknown
    people?: unknown
    reservationCode?: unknown
}

export interface ReservationInfo {
    code: string
    name: string | null
    people: number | null
    time: string | null
}

export type CodeGenerator = () => string

const MAX_RESERVATION_NAME_LENGTH = 60
const MAX_CODE_ATTEMPTS = 100
const RESERVATION_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/

export const generateReservationCode: CodeGenerator = () =>
    `RT-${randomInt(0, 10000).toString().padStart(4, '0')}`

function isPositiveInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function normalizeDescription(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
}

export class TableService {
    constructor(
        private readonly tableRepository: TableRepository,
        private readonly restaurantRepository: RestaurantRepository,
        private readonly codeGenerator: CodeGenerator = generateReservationCode
    ) {}

    async create(restaurantId: string, dto: TableDataDTO): Promise<Table> {
        await this.ensureRestaurantExists(restaurantId)
        const { number, description, capacity } = this.validateTableData(dto)

        if (await this.tableRepository.existsNumber(restaurantId, number)) {
            throw new DuplicatedTableNumberError()
        }

        const now = new Date().toISOString()
        const table: Table = {
            id: randomUUID(),
            restaurantId,
            number,
            description,
            capacity,
            status: 'libre',
            reservationCode: null,
            reservationName: null,
            reservationPeople: null,
            reservationTime: null,
            createdAt: now,
            updatedAt: now
        }

        await this.saveHandlingDuplicates(table)
        return table
    }

    async update(restaurantId: string, id: string, dto: TableDataDTO): Promise<Table> {
        const existing = await this.getOwnTable(restaurantId, id)
        const { number, description, capacity } = this.validateTableData(dto)

        if (await this.tableRepository.existsNumber(restaurantId, number, id)) {
            throw new DuplicatedTableNumberError()
        }

        const updated: Table = {
            ...existing,
            number,
            description,
            capacity,
            updatedAt: new Date().toISOString()
        }

        await this.saveHandlingDuplicates(updated)
        return updated
    }

    async findByRestaurantId(restaurantId: string): Promise<Table[]> {
        await this.ensureRestaurantExists(restaurantId)
        return this.tableRepository.findByRestaurantId(restaurantId)
    }

    async findById(restaurantId: string, id: string): Promise<Table> {
        return this.getOwnTable(restaurantId, id)
    }

    async changeStatus(restaurantId: string, id: string, dto: ChangeTableStatusDTO): Promise<Table> {
        const existing = await this.getOwnTable(restaurantId, id)
        const status = normalizeTableStatus(dto.status)
        const updatedAt = new Date().toISOString()

        let updated: Table
        if (status === 'reservada') {
            const reservationName = this.validateReservationName(dto.reservationName)
            const reservationPeople = this.validateParty(dto.reservationPeople, existing.capacity)
            const reservationTime = this.validateReservationTime(dto.reservationTime)
            const reservationCode = existing.status === 'reservada' && existing.reservationCode
                ? existing.reservationCode
                : await this.generateUniqueCode(restaurantId)

            updated = {
                ...existing,
                status,
                reservationCode,
                reservationName,
                reservationPeople,
                reservationTime,
                updatedAt
            }
        } else {
            updated = {
                ...existing,
                status,
                reservationCode: null,
                reservationName: null,
                reservationPeople: null,
                reservationTime: null,
                updatedAt
            }
        }

        await this.tableRepository.save(updated)
        return updated
    }

    async getReservation(restaurantId: string, code: string): Promise<{ table: Table, reservation: ReservationInfo }> {
        await this.ensureRestaurantExists(restaurantId)
        const table = await this.tableRepository.findByReservationCode(restaurantId, normalizeReservationCode(code))
        if (!table || !table.reservationCode) {
            throw new InvalidReservationCodeError()
        }

        return {
            table,
            reservation: {
                code: table.reservationCode,
                name: table.reservationName,
                people: table.reservationPeople,
                time: table.reservationTime
            }
        }
    }

    async occupy(restaurantId: string, dto: OccupyTableDTO): Promise<Table> {
        await this.ensureRestaurantExists(restaurantId)

        if (typeof dto.reservationCode === 'string' && dto.reservationCode.trim() !== '') {
            const table = await this.tableRepository.findByReservationCode(
                restaurantId,
                normalizeReservationCode(dto.reservationCode)
            )
            if (!table) {
                throw new InvalidReservationCodeError()
            }
            return this.occupyExpecting(table.id, 'reservada')
        }

        if (typeof dto.tableId !== 'string' || dto.tableId.trim() === '') {
            throw new InvalidOccupyRequestError()
        }

        const table = await this.getOwnTable(restaurantId, dto.tableId)
        this.validateParty(dto.people, table.capacity)
        return this.occupyExpecting(table.id, 'libre')
    }

    private async occupyExpecting(id: string, expected: 'libre' | 'reservada'): Promise<Table> {
        const occupied = await this.tableRepository.occupyIfStatus(id, expected)
        if (!occupied) {
            throw new TableNotAvailableError()
        }
        const table = await this.tableRepository.findById(id)
        if (!table) {
            throw new TableNotFoundError()
        }
        return table
    }

    private async ensureRestaurantExists(restaurantId: string): Promise<void> {
        const restaurant = await this.restaurantRepository.findById(restaurantId)
        if (!restaurant) {
            throw new RestaurantNotFoundError()
        }
    }

    private async getOwnTable(restaurantId: string, id: string): Promise<Table> {
        await this.ensureRestaurantExists(restaurantId)
        const table = await this.tableRepository.findById(id)
        if (!table || table.restaurantId !== restaurantId) {
            throw new TableNotFoundError()
        }
        return table
    }

    private validateTableData(dto: TableDataDTO): { number: number, description: string | null, capacity: number } {
        if (!isPositiveInteger(dto.number)) {
            throw new InvalidTableNumberError()
        }
        if (!isPositiveInteger(dto.capacity)) {
            throw new InvalidTableCapacityError()
        }
        return {
            number: dto.number,
            description: normalizeDescription(dto.description),
            capacity: dto.capacity
        }
    }

    /** Valida un número de personas opcional (null/undefined → null). */
    private validateParty(value: unknown, capacity: number): number | null {
        if (value === undefined || value === null) return null
        if (!isPositiveInteger(value)) {
            throw new InvalidPartySizeError()
        }
        if (value > capacity) {
            throw new TableCapacityExceededError()
        }
        return value
    }

    private validateReservationName(value: unknown): string | null {
        if (value === undefined || value === null) return null
        if (typeof value !== 'string') {
            throw new InvalidReservationNameError()
        }
        const trimmed = value.trim()
        if (trimmed === '') return null
        if (trimmed.length > MAX_RESERVATION_NAME_LENGTH) {
            throw new InvalidReservationNameError()
        }
        return trimmed
    }

    private validateReservationTime(value: unknown): string | null {
        if (value === undefined || value === null) return null
        if (typeof value !== 'string' || !RESERVATION_TIME_REGEX.test(value)) {
            throw new InvalidReservationTimeError()
        }
        return value
    }

    private async generateUniqueCode(restaurantId: string): Promise<string> {
        for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
            const code = this.codeGenerator()
            if (!await this.tableRepository.existsReservationCode(restaurantId, code)) {
                return code
            }
        }
        throw new Error('No se pudo generar un código de reserva único')
    }

    private async saveHandlingDuplicates(table: Table): Promise<void> {
        try {
            await this.tableRepository.save(table)
        } catch (error) {
            if ((error as { code?: string })?.code === 'SQLITE_CONSTRAINT') {
                throw new DuplicatedTableNumberError()
            }
            throw error
        }
    }
}
