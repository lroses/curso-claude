import { importProvidersFrom, provideZonelessChangeDetection, signal } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { LucideAngularModule, Plus, Edit, LayoutGrid, LockOpen } from 'lucide-angular'
import { of } from 'rxjs'
import { TableListComponent } from './table-list.component'
import { TableStore } from '../../store/table.store'
import type { Table } from '../../models/table.model'

const base: Table = {
  id: 't1', restaurantId: 'rest-1', number: 1, description: null, capacity: 2, status: 'libre',
  reservationCode: null, reservationName: null, reservationPeople: null, reservationTime: null,
  createdAt: '', updatedAt: ''
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable()
  fixture.detectChanges()
}

async function setup(tables: Table[], setStatusImpl: () => Promise<void> = () => Promise.resolve()) {
  const store = {
    tables: signal(tables),
    loading: signal(false),
    error: signal<string | null>(null),
    loadByRestaurant: vi.fn(),
    setStatus: vi.fn(setStatusImpl)
  }
  TestBed.configureTestingModule({
    imports: [TableListComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      importProvidersFrom(LucideAngularModule.pick({ Plus, Edit, LayoutGrid, LockOpen })),
      { provide: TableStore, useValue: store },
      { provide: ActivatedRoute, useValue: { parent: { paramMap: of(convertToParamMap({ restaurantId: 'rest-1' })) } } }
    ]
  })
  const fixture = TestBed.createComponent(TableListComponent)
  fixture.detectChanges()
  await settle(fixture)
  return { fixture, store, el: fixture.nativeElement as HTMLElement }
}

describe('TableListComponent', () => {
  it('carga las mesas del restaurante', async () => {
    const { store } = await setup([base])
    expect(store.loadByRestaurant).toHaveBeenCalledWith('rest-1')
  })

  it('muestra el estado con texto y no ofrece borrar', async () => {
    const { el } = await setup([base])
    expect(el.textContent).toContain('Libre')
    expect(el.querySelector('[aria-label*="Eliminar"], [aria-label*="Borrar"], .btn-danger')).toBeNull()
  })

  it('solo ofrece Liberar en mesas ocupadas o reservadas, con aria-label con el número', async () => {
    const { el } = await setup([
      base,
      { ...base, id: 't2', number: 2, status: 'ocupada' },
      { ...base, id: 't3', number: 3, status: 'reservada', reservationCode: 'RT-4821', reservationName: 'Laura', reservationPeople: 4, reservationTime: '21:00' }
    ])
    expect(el.querySelector('[aria-label="Liberar mesa 1"]')).toBeNull()
    expect(el.querySelector('[aria-label="Liberar mesa 2"]')).not.toBeNull()
    expect(el.querySelector('[aria-label="Liberar mesa 3"]')).not.toBeNull()
    expect(el.querySelector('[aria-label="Editar mesa 1"]')).not.toBeNull()
  })

  it('muestra código y datos de la reserva', async () => {
    const { el } = await setup([
      { ...base, status: 'reservada', reservationCode: 'RT-4821', reservationName: 'Laura', reservationPeople: 4, reservationTime: '21:00' }
    ])
    expect(el.textContent).toContain('RT-4821')
    expect(el.textContent).toContain('Laura')
    expect(el.textContent).toContain('21:00')
  })

  it('liberar llama al store con estado libre', async () => {
    const { el, store } = await setup([{ ...base, status: 'ocupada' }])
    ;(el.querySelector('[aria-label="Liberar mesa 1"]') as HTMLButtonElement).click()
    await Promise.resolve()
    expect(store.setStatus).toHaveBeenCalledWith('rest-1', 't1', 'libre')
  })

  it('si liberar falla muestra el error con role=alert', async () => {
    const { fixture, el } = await setup(
      [{ ...base, status: 'ocupada' }],
      () => Promise.reject({ error: { message: 'Mesa no encontrada' } })
    )
    ;(el.querySelector('[aria-label="Liberar mesa 1"]') as HTMLButtonElement).click()
    await settle(fixture)
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Mesa no encontrada')
  })
})
