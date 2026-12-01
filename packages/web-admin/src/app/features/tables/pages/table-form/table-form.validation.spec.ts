import { validateTableForm } from './table-form.validation'

describe('validateTableForm', () => {
  it('acepta enteros positivos', () => {
    expect(validateTableForm({ number: 5, capacity: 6 })).toEqual({})
  })

  it('rechaza vacío, cero, negativos y decimales', () => {
    for (const bad of [null, 0, -1, 1.5]) {
      const errors = validateTableForm({ number: bad, capacity: bad })
      expect(errors.number).toBeTruthy()
      expect(errors.capacity).toBeTruthy()
    }
  })
})
