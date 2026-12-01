export type TableStatus = 'libre' | 'ocupada' | 'reservada'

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

export interface CreateTableDto {
  number: number
  description?: string | null
  capacity: number
}

export type UpdateTableDto = CreateTableDto

export interface UpdateTableStatusDto {
  status: TableStatus
}
