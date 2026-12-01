import { Component, inject, OnInit, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TableStore } from '../../store/table.store'
import { validateTableForm, type TableFormErrors } from './table-form.validation'

@Component({
  selector: 'app-table-form',
  standalone: true,
  imports: [FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './table-form.component.html',
  styleUrl: './table-form.component.css'
})
export class TableFormComponent implements OnInit {
  private readonly store = inject(TableStore)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)

  isEditing = false
  tableId: string | null = null
  restaurantId = ''
  readonly loading = signal(false)
  readonly error = signal<string | null>(null)
  readonly fieldErrors = signal<TableFormErrors>({})

  form: { number: number | null; description: string; capacity: number | null } = {
    number: null,
    description: '',
    capacity: null
  }

  get pageTitle(): string {
    return this.isEditing ? 'Editar mesa' : 'Nueva mesa'
  }

  get listUrl(): string {
    return `/restaurants/${this.restaurantId}/tables`
  }

  async ngOnInit(): Promise<void> {
    this.restaurantId = this.route.parent?.snapshot.params['restaurantId'] ?? ''
    const id = this.route.snapshot.paramMap.get('id')
    if (!id || !this.restaurantId) return

    this.isEditing = true
    this.tableId = id
    if (this.store.tables().length === 0) {
      await this.store.loadByRestaurant(this.restaurantId)
    }
    const found = this.store.tables().find(t => t.id === id)
    if (found) {
      this.form = { number: found.number, description: found.description ?? '', capacity: found.capacity }
    } else {
      this.error.set('No se pudo cargar la mesa.')
    }
  }

  async onSubmit(): Promise<void> {
    this.error.set(null)
    const errors = validateTableForm(this.form)
    this.fieldErrors.set(errors)
    if (Object.keys(errors).length > 0) return

    const dto = {
      number: this.form.number as number,
      description: this.form.description.trim() || null,
      capacity: this.form.capacity as number
    }
    this.loading.set(true)
    try {
      if (this.isEditing && this.tableId) {
        await this.store.update(this.restaurantId, this.tableId, dto)
      } else {
        await this.store.create(this.restaurantId, dto)
      }
      this.router.navigate(['/restaurants', this.restaurantId, 'tables'])
    } catch (err: any) {
      this.error.set(err?.error?.message ?? err?.error?.error ?? 'Error al guardar la mesa.')
    } finally {
      this.loading.set(false)
    }
  }
}
