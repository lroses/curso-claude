export interface TableFormValues {
  number: number | null
  capacity: number | null
}

export interface TableFormErrors {
  number?: string
  capacity?: string
}

const isPositiveInteger = (value: number | null): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value > 0

export function validateTableForm(values: TableFormValues): TableFormErrors {
  const errors: TableFormErrors = {}
  if (!isPositiveInteger(values.number)) {
    errors.number = 'El número de mesa debe ser un entero mayor que 0'
  }
  if (!isPositiveInteger(values.capacity)) {
    errors.capacity = 'La capacidad debe ser un entero mayor que 0'
  }
  return errors
}
