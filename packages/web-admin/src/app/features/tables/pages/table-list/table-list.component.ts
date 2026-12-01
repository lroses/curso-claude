import { Component, inject, OnInit, signal } from '@angular/core'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TableStore } from '../../store/table.store'
import type { Table, TableStatus } from '../../models/table.model'

export const STATUS_LABELS: Record<TableStatus, string> = {
  libre: 'Libre',
  ocupada: 'Ocupada',
  reservada: 'Reservada'
}

@Component({
  selector: 'app-table-list',
  standalone: true,
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './table-list.component.html',
  styleUrl: './table-list.component.css'
})
export class TableListComponent implements OnInit {
  readonly store = inject(TableStore)
  private readonly route = inject(ActivatedRoute)
  restaurantId = ''
  readonly actionError = signal<string | null>(null)

  ngOnInit(): void {
    this.route.parent?.paramMap.subscribe(params => {
      this.restaurantId = params.get('restaurantId') ?? ''
      if (this.restaurantId) {
        this.store.loadByRestaurant(this.restaurantId)
      }
    })
  }

  statusLabel(status: TableStatus): string {
    return STATUS_LABELS[status]
  }

  async onRelease(table: Table): Promise<void> {
    if (!this.restaurantId) return
    this.actionError.set(null)
    try {
      await this.store.setStatus(this.restaurantId, table.id, 'libre')
    } catch (err: any) {
      this.actionError.set(err?.error?.message ?? err?.error?.error ?? `No se pudo liberar la mesa ${table.number}.`)
    }
  }
}
