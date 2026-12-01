import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Table, UpdateTableStatusDto } from '../models/table.model';
import { TableService } from '../services/table.service';

/** Mensaje apto para mostrar: `message` (errores de dominio) o `error` (middlewares), por código HTTP. */
function describeError(err: any, fallback: string): string {
  const body = err?.error;
  const apiMessage = body?.message ?? (typeof body?.error === 'string' ? body.error : null);
  switch (err?.status) {
    case 403:
      return 'No tienes permisos para gestionar las mesas de este restaurante';
    case 404:
      return apiMessage ?? 'Mesa no encontrada';
    case 409:
      return apiMessage ?? 'La mesa ya no está disponible';
    default:
      return apiMessage ?? fallback;
  }
}

@Injectable({ providedIn: 'root' })
export class TableStore {
  private readonly tableService = inject(TableService);

  private readonly _tables = signal<Table[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  private pollingInterval: ReturnType<typeof setInterval> | null = null;

  readonly tables = this._tables.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  async loadTables(restaurantId: string): Promise<void> {
    this._loading.set(true);
    try {
      const tables = await firstValueFrom(this.tableService.getAll(restaurantId));
      this._tables.set(tables);
      this._error.set(null);
    } catch (err: any) {
      this._error.set(describeError(err, 'Error al cargar las mesas'));
    } finally {
      this._loading.set(false);
    }
  }

  /** Devuelve true si el cambio se aplicó; en caso contrario deja el motivo en `error`. */
  async updateStatus(restaurantId: string, tableId: string, dto: UpdateTableStatusDto): Promise<boolean> {
    this._error.set(null);
    try {
      const updated = await firstValueFrom(this.tableService.updateStatus(restaurantId, tableId, dto));
      this._tables.update(tables => tables.map(t => (t.id === updated.id ? updated : t)));
      return true;
    } catch (err: any) {
      this._error.set(describeError(err, 'Error al actualizar la mesa'));
      return false;
    }
  }

  clearError(): void {
    this._error.set(null);
  }

  startPolling(restaurantId: string): void {
    this.stopPolling();
    this.loadTables(restaurantId);
    this.pollingInterval = setInterval(() => this.loadTables(restaurantId), 30000);
  }

  stopPolling(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }
}
