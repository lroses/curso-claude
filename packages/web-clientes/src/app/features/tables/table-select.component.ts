import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { HttpErrorResponse } from '@angular/common/http'
import { RestaurantService } from '../../core/services/restaurant.service'
import { TableService } from '../../core/services/table.service'
import { TableSessionStore } from '../../core/store/table-session.store'
import { Restaurant } from '../../core/models/restaurant.model'
import { Reservation, Table, TableStatus } from '../../core/models/table.model'
import { TableLook, TablePlanComponent, TableView } from './table-plan.component'

type Mode = 'elegir' | 'reserva'

interface PeopleChip {
  value: number
  label: string
}

const REFRESH_MS = 10_000
const NOT_AVAILABLE_MSG = 'La mesa ya no está disponible, elige otra'
const LOOK_TEXT: Record<TableLook, string> = {
  libre: 'Libre',
  reservada: 'Reservada',
  ocupada: 'Ocupada',
  mine: 'Tu mesa'
}

function personas(n: number): string {
  return n === 1 ? 'persona' : 'personas'
}

/** Anchura de la superficie de la mesa: reproduce las del prototipo (1, 2, 3, 4, 6, 8) y cubre el resto. */
export function tableSurfaceWidth(capacity: number): number {
  return Math.min(188, 36 + 19 * capacity)
}

function range(n: number): number[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => i)
}

@Component({
  selector: 'app-table-select',
  standalone: true,
  imports: [RouterLink, TablePlanComponent],
  templateUrl: './table-select.component.html',
  styleUrl: './table-select.component.css'
})
export class TableSelectComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly restaurantService = inject(RestaurantService)
  private readonly tableService = inject(TableService)
  private readonly session = inject(TableSessionStore)

  readonly chips: PeopleChip[] = [
    { value: 0, label: 'Todas' },
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
    { value: 4, label: '4' },
    { value: 5, label: '5' },
    { value: 6, label: '6+' }
  ]

  restaurantId = ''
  private refreshTimer: ReturnType<typeof setInterval> | null = null

  readonly restaurant = signal<Restaurant | null>(null)
  readonly tables = signal<Table[]>([])
  readonly loading = signal(true)
  readonly loadError = signal<string | null>(null)

  readonly mode = signal<Mode>('elegir')
  readonly people = signal(0)
  readonly selectedId = signal<string | null>(null)

  readonly code = signal('')
  readonly validating = signal(false)
  readonly resError = signal(false)
  readonly reservation = signal<{ reservation: Reservation; table: Table } | null>(null)

  readonly occupying = signal(false)
  readonly alertMsg = signal<string | null>(null)

  readonly isElegir = computed(() => this.mode() === 'elegir')

  readonly selectedTable = computed<Table | null>(() => {
    const id = this.selectedId()
    if (!id) return null
    return this.tables().find(t => t.id === id) ?? this.reservation()?.table ?? null
  })

  readonly freeLabel = computed(() => {
    const people = this.people()
    const free = this.tables().filter(t => t.status === 'libre' && this.fits(t, people)).length
    let text = free + (free === 1 ? ' mesa libre' : ' mesas libres')
    if (people) {
      text += ' para ' + (people === 6 ? '6 o más' : people) + ' ' + personas(people)
    }
    return text
  })

  readonly summary = computed(() => {
    const all = this.tables()
    const free = all.filter(t => t.status === 'libre').length
    return `${all.length} mesas · ${free} libres`
  })

  readonly tableViews = computed<TableView[]>(() => {
    const isElegir = this.isElegir()
    const people = this.people()
    const selectedId = this.selectedId()

    return this.tables().map(t => {
      const selected = selectedId === t.id
      const match = this.fits(t, people)
      const selectable = isElegir && t.status === 'libre' && match
      const look: TableLook = selected ? 'mine' : t.status
      const label = LOOK_TEXT[look]
      return {
        table: t,
        short: 'M' + t.number,
        selected,
        disabled: !selectable && !selected,
        dim: !selected && ((isElegir && !match) || (!isElegir && !!selectedId)),
        look,
        label,
        aria: `Mesa ${t.number}, ${t.capacity} ${personas(t.capacity)}, ${label}`,
        width: tableSurfaceWidth(t.capacity),
        topSeats: range(Math.ceil(t.capacity / 2)),
        bottomSeats: range(Math.floor(t.capacity / 2))
      }
    })
  })

  readonly origin = computed(() => {
    const res = this.reservation()
    return res ? 'Reserva ' + res.reservation.code : 'Elegida en sala'
  })

  readonly reservationDetails = computed(() => {
    const res = this.reservation()?.reservation
    if (!res) return ''
    const parts: string[] = []
    if (res.name) parts.push('A nombre de ' + res.name)
    if (res.people) parts.push(`${res.people} ${personas(res.people)}`)
    if (res.time) parts.push(res.time + ' h')
    return parts.join(' · ')
  })

  readonly emptyHint = computed(() =>
    this.isElegir()
      ? 'Toca una mesa libre del plano para elegirla.'
      : 'Valida tu código y te asignaremos la mesa reservada.'
  )

  ngOnInit(): void {
    this.restaurantId = this.route.snapshot.paramMap.get('id') ?? ''
    this.restaurantService.getById(this.restaurantId).subscribe({
      next: restaurant => this.restaurant.set(restaurant),
      error: () => {}
    })
    this.loadTables(true)
    this.refreshTimer = setInterval(() => this.loadTables(false), REFRESH_MS)
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
    }
  }

  // --- Modo ---

  toElegir(): void {
    if (this.isElegir()) return
    this.mode.set('elegir')
    this.selectedId.set(null)
    this.reservation.set(null)
    this.resError.set(false)
    this.alertMsg.set(null)
  }

  toReserva(): void {
    if (!this.isElegir()) return
    this.mode.set('reserva')
    this.selectedId.set(null)
    this.people.set(0)
    this.alertMsg.set(null)
  }

  // --- Modo elegir ---

  pickPeople(value: number): void {
    this.people.set(value)
    const selected = this.selectedTable()
    if (selected && !this.fits(selected, value)) {
      this.selectedId.set(null)
    }
  }

  pickTable(view: TableView): void {
    if (view.disabled || !this.isElegir()) return
    this.selectedId.set(view.table.id)
    this.alertMsg.set(null)
  }

  // --- Modo reserva ---

  onCode(event: Event): void {
    const input = event.target as HTMLInputElement
    const upper = input.value.toUpperCase()
    input.value = upper
    this.code.set(upper)
    this.resError.set(false)
  }

  validateCode(event: Event): void {
    event.preventDefault()
    const code = this.code().trim()
    if (!code || this.validating()) {
      this.resError.set(!code)
      return
    }
    this.validating.set(true)
    this.alertMsg.set(null)
    this.tableService.getReservation(this.restaurantId, code).subscribe({
      next: lookup => {
        this.validating.set(false)
        this.resError.set(false)
        this.reservation.set({ reservation: lookup.reservation, table: lookup.table })
        this.selectedId.set(lookup.table.id)
      },
      error: (err: HttpErrorResponse) => {
        this.validating.set(false)
        this.reservation.set(null)
        this.selectedId.set(null)
        if (err.status === 404 || err.status === 400) {
          this.resError.set(true)
        } else {
          this.alertMsg.set(this.messageOf(err, 'No se pudo validar el código. Inténtalo de nuevo.'))
        }
      }
    })
  }

  // --- Panel «Tu mesa» ---

  clearSelection(): void {
    this.selectedId.set(null)
    this.reservation.set(null)
    this.alertMsg.set(null)
    if (!this.isElegir()) {
      this.code.set('')
    }
  }

  continueToMenu(): void {
    const selected = this.selectedTable()
    if (!selected || this.occupying()) return

    const res = this.reservation()
    const request$ = res
      ? this.tableService.occupyByReservation(this.restaurantId, res.reservation.code)
      : this.tableService.occupyByTable(this.restaurantId, selected.id, this.people() || undefined)

    this.occupying.set(true)
    this.alertMsg.set(null)
    request$.subscribe({
      next: table => {
        this.session.set(this.restaurantId, table)
        this.router.navigate(['/restaurants', this.restaurantId])
      },
      error: (err: HttpErrorResponse) => {
        this.occupying.set(false)
        if (res && err.status === 404) {
          this.reservation.set(null)
          this.selectedId.set(null)
          this.resError.set(true)
          this.loadTables(false)
        } else if (err.status === 409 || err.status === 404) {
          this.alertMsg.set(NOT_AVAILABLE_MSG)
          this.selectedId.set(null)
          this.reservation.set(null)
          this.loadTables(false)
        } else {
          this.alertMsg.set(this.messageOf(err, 'No se pudo ocupar la mesa. Inténtalo de nuevo.'))
        }
      }
    })
  }

  // --- Datos ---

  private loadTables(initial: boolean): void {
    if (!initial && this.occupying()) return
    this.tableService.getAll(this.restaurantId).subscribe({
      next: tables => {
        this.tables.set(tables)
        this.loading.set(false)
        this.loadError.set(null)
        this.checkSelectionStillValid()
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false)
        if (initial) {
          this.loadError.set(this.messageOf(err, 'Error al cargar las mesas'))
        }
      }
    })
  }

  /** Tras refrescar: si la mesa elegida ya no está disponible, se deselecciona y se avisa. */
  private checkSelectionStillValid(): void {
    const id = this.selectedId()
    if (!id || this.occupying()) return
    const current = this.tables().find(t => t.id === id)
    const expected: TableStatus = this.reservation() ? 'reservada' : 'libre'
    if (!current || current.status !== expected) {
      this.selectedId.set(null)
      this.reservation.set(null)
      this.alertMsg.set(NOT_AVAILABLE_MSG)
    }
  }

  private fits(table: Table, people: number): boolean {
    return people === 0 || table.capacity >= people
  }

  private messageOf(err: HttpErrorResponse, fallback: string): string {
    const body = err.error as { message?: string; error?: string } | null
    return body?.message ?? body?.error ?? fallback
  }

  capLabel(table: Table): string {
    return `Hasta ${table.capacity} ${personas(table.capacity)}`
  }
}
