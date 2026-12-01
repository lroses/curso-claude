import { Component, importProvidersFrom, provideZonelessChangeDetection, signal } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { LucideAngularModule, ChevronLeft } from 'lucide-angular'
import { TableFormComponent } from './table-form.component'
import { TableStore } from '../../store/table.store'

@Component({ template: '' })
class BlankPage {}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await Promise.resolve()
  await new Promise(resolve => setTimeout(resolve))
  await fixture.whenStable()
  fixture.detectChanges()
}

async function setup(options: { tableId?: string; createImpl?: () => Promise<void> } = {}) {
  const store = {
    tables: signal([{ id: 't9', number: 9, description: null, capacity: 2 }]),
    loadByRestaurant: vi.fn(() => Promise.resolve()),
    create: vi.fn(options.createImpl ?? (() => Promise.resolve())),
    update: vi.fn(() => Promise.resolve())
  }
  TestBed.configureTestingModule({
    imports: [TableFormComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([{ path: '**', component: BlankPage }]),
      importProvidersFrom(LucideAngularModule.pick({ ChevronLeft })),
      { provide: TableStore, useValue: store },
      {
        provide: ActivatedRoute,
        useValue: {
          parent: { snapshot: { params: { restaurantId: 'rest-1' } } },
          snapshot: { paramMap: convertToParamMap(options.tableId ? { id: options.tableId } : {}) }
        }
      }
    ]
  })
  const fixture = TestBed.createComponent(TableFormComponent)
  fixture.detectChanges()
  await settle(fixture)
  return { fixture, store, el: fixture.nativeElement as HTMLElement }
}

function type(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector(selector) as HTMLInputElement
  input.value = value
  input.dispatchEvent(new Event('input'))
}

describe('TableFormComponent', () => {
  it('cada campo tiene su label asociado', async () => {
    const { el } = await setup()
    for (const id of ['number', 'capacity', 'description']) {
      expect(el.querySelector(`label[for="${id}"]`)).not.toBeNull()
      expect(el.querySelector(`#${id}`)).not.toBeNull()
    }
  })

  it('con datos inválidos no guarda y muestra errores role=alert', async () => {
    const { fixture, store, el } = await setup()
    ;(el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await settle(fixture)
    expect(store.create).not.toHaveBeenCalled()
    expect(el.querySelectorAll('[role="alert"]').length).toBe(2)
  })

  it('crea la mesa con los datos del formulario', async () => {
    const { fixture, store, el } = await setup()
    type(el, '#number', '5')
    type(el, '#capacity', '6')
    type(el, '#description', '  Junto a la ventana ')
    await settle(fixture)
    ;(el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await settle(fixture)
    expect(store.create).toHaveBeenCalledWith('rest-1', { number: 5, description: 'Junto a la ventana', capacity: 6 })
  })

  it('muestra el mensaje de la API ante un 409', async () => {
    const { fixture, el } = await setup({
      createImpl: () => Promise.reject({ error: { message: 'Ya existe una mesa con ese número en el restaurante' } })
    })
    type(el, '#number', '5')
    type(el, '#capacity', '6')
    await settle(fixture)
    ;(el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await settle(fixture)
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Ya existe una mesa')
  })

  it('en edición precarga los valores y actualiza', async () => {
    const { fixture, store, el } = await setup({ tableId: 't9' })
    expect((el.querySelector('#number') as HTMLInputElement).value).toBe('9')
    ;(el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    await settle(fixture)
    expect(store.update).toHaveBeenCalledWith('rest-1', 't9', { number: 9, description: null, capacity: 2 })
  })
})
