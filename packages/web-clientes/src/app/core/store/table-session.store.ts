import { Injectable, signal } from '@angular/core'
import { Table } from '../models/table.model'

const STORAGE_KEY = 'resttek.tableSession'

interface TableSession {
  restaurantId: string
  table: Table
}

/**
 * Mesa que ocupa el cliente en un restaurante (store local, como CartStore).
 * Se persiste en sessionStorage para sobrevivir a recargas de la página.
 */
@Injectable({ providedIn: 'root' })
export class TableSessionStore {
  private readonly _restaurantId = signal<string | null>(null)
  private readonly _table = signal<Table | null>(null)

  readonly restaurantId = this._restaurantId.asReadonly()
  readonly table = this._table.asReadonly()

  constructor() {
    const saved = this.read()
    if (saved) {
      this._restaurantId.set(saved.restaurantId)
      this._table.set(saved.table)
    }
  }

  /** Mesa de la sesión si pertenece a ese restaurante; si no, `null`. */
  tableFor(restaurantId: string): Table | null {
    return this._restaurantId() === restaurantId ? this._table() : null
  }

  set(restaurantId: string, table: Table): void {
    this._restaurantId.set(restaurantId)
    this._table.set(table)
    this.write({ restaurantId, table })
  }

  clear(): void {
    this._restaurantId.set(null)
    this._table.set(null)
    this.write(null)
  }

  private read(): TableSession | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<TableSession> | null
      if (parsed && typeof parsed.restaurantId === 'string' && parsed.table && typeof parsed.table.id === 'string') {
        return parsed as TableSession
      }
    } catch {
      // sessionStorage no disponible o contenido corrupto: se ignora
    }
    return null
  }

  private write(session: TableSession | null): void {
    try {
      if (session) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
      } else {
        sessionStorage.removeItem(STORAGE_KEY)
      }
    } catch {
      // sessionStorage no disponible: la sesión vive solo en memoria
    }
  }
}
