export type TableStatus = 'libre' | 'ocupada' | 'reservada'

/**
 * Mesa tal como la ve el cliente: la API omite las claves `reservation*`
 * para el rol `cliente`, por eso son opcionales.
 */
export interface Table {
  id: string
  restaurantId: string
  number: number
  description: string | null
  capacity: number
  status: TableStatus
  reservationCode?: string | null
  reservationName?: string | null
  reservationPeople?: number | null
  reservationTime?: string | null
  createdAt: string
  updatedAt: string
}

export interface Reservation {
  code: string
  name: string | null
  people: number | null
  time: string | null
}

/** Respuesta de `GET /restaurants/:restaurantId/tables/by-reservation/:code`. */
export interface ReservationLookup {
  table: Table
  reservation: Reservation
}
