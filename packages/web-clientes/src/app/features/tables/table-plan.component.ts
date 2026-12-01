import { Component, EventEmitter, Input, Output } from '@angular/core'
import { Table, TableStatus } from '../../core/models/table.model'

export type TableLook = TableStatus | 'mine'

/** Datos ya calculados de una mesa para pintarla en el plano. */
export interface TableView {
  table: Table
  short: string
  selected: boolean
  disabled: boolean
  dim: boolean
  look: TableLook
  label: string
  aria: string
  width: number
  topSeats: number[]
  bottomSeats: number[]
}

/** Leyenda y plano «Mesas del restaurante» de la pantalla de selección de mesa. */
@Component({
  selector: 'app-table-plan',
  standalone: true,
  templateUrl: './table-plan.component.html',
  styleUrl: './table-plan.component.css'
})
export class TablePlanComponent {
  @Input({ required: true }) views: TableView[] = []
  @Input() summary = ''
  @Input() loading = false
  @Input() loadError: string | null = null
  @Output() readonly pick = new EventEmitter<TableView>()
}
