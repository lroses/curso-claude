import { InvalidTableStatusError } from '@errors/DomainErrors.js'

export const VALID_TABLE_STATUSES = ['libre', 'ocupada', 'reservada'] as const

export type TableStatus = typeof VALID_TABLE_STATUSES[number]

export interface Table {
    id: string
    restaurantId: string
    number: number
    description: string | null
    capacity: number
    status: TableStatus
    reservationCode: string | null
    reservationName: string | null
    reservationPeople: number | null
    reservationTime: string | null
    createdAt: string
    updatedAt: string
}

export function normalizeTableStatus(value: unknown): TableStatus {
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : ''
    if (!VALID_TABLE_STATUSES.includes(normalized as TableStatus)) {
        throw new InvalidTableStatusError(
            `Estado de mesa inválido: ${String(value)}. Debe ser uno de: ${VALID_TABLE_STATUSES.join(', ')}`
        )
    }
    return normalized as TableStatus
}

export function normalizeReservationCode(code: string): string {
    return code.trim().toUpperCase()
}
