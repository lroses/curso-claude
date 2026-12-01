import { Component, inject, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { AuthStore } from '@resttek/web-shared';
import { TableStore } from '../../store/table.store';
import { OrderStore } from '../../../orders/store/order.store';
import { Table, TableStatus, UpdateTableStatusDto } from '../../models/table.model';

const STATUS_LABELS: Record<TableStatus, string> = {
  libre: 'Libre',
  ocupada: 'Ocupada',
  reservada: 'Reservada'
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

@Component({
  selector: 'app-mesas',
  standalone: true,
  templateUrl: './mesas.component.html',
  styleUrl: './mesas.component.css'
})
export class MesasComponent implements OnInit, OnDestroy {
  private readonly authStore = inject(AuthStore);
  readonly tableStore = inject(TableStore);
  readonly orderStore = inject(OrderStore);

  readonly statuses: TableStatus[] = ['libre', 'reservada', 'ocupada'];

  /** Mesa cuyo formulario de reserva está abierto. */
  readonly reservingTableId = signal<string | null>(null);
  readonly formName = signal('');
  readonly formPeople = signal('');
  readonly formTime = signal('');
  readonly formError = signal<string | null>(null);
  readonly saving = signal(false);

  readonly freeCount = computed(() => this.tableStore.tables().filter(t => t.status === 'libre').length);

  private get restaurantId(): string | undefined {
    return this.authStore.user()?.restaurantId ?? undefined;
  }

  ngOnInit(): void {
    const restaurantId = this.restaurantId;
    if (!restaurantId) return;
    this.tableStore.startPolling(restaurantId);
    this.orderStore.startPolling(restaurantId);
  }

  ngOnDestroy(): void {
    this.tableStore.stopPolling();
    this.orderStore.stopPolling();
  }

  statusLabel(status: TableStatus): string {
    return STATUS_LABELS[status];
  }

  ordersOf(table: Table) {
    return this.orderStore.orders().filter(order => order.tableId === table.id);
  }

  async setStatus(table: Table, status: TableStatus): Promise<void> {
    const restaurantId = this.restaurantId;
    if (!restaurantId) return;
    if (status === 'reservada') {
      this.openReservation(table);
      return;
    }
    this.closeReservation();
    await this.tableStore.updateStatus(restaurantId, table.id, { status });
  }

  openReservation(table: Table): void {
    this.tableStore.clearError();
    this.formError.set(null);
    this.formName.set(table.reservationName ?? '');
    this.formPeople.set(table.reservationPeople ? String(table.reservationPeople) : '');
    this.formTime.set(table.reservationTime ?? '');
    this.reservingTableId.set(table.id);
  }

  closeReservation(): void {
    this.reservingTableId.set(null);
    this.formError.set(null);
  }

  async confirmReservation(table: Table): Promise<void> {
    const restaurantId = this.restaurantId;
    if (!restaurantId) return;

    const name = this.formName().trim();
    const peopleText = this.formPeople().trim();
    const time = this.formTime().trim();
    const dto: UpdateTableStatusDto = { status: 'reservada' };

    if (name.length > 60) {
      this.formError.set('El nombre no puede superar 60 caracteres');
      return;
    }
    if (name) dto.reservationName = name;

    if (peopleText) {
      const people = Number(peopleText);
      if (!Number.isInteger(people) || people < 1) {
        this.formError.set('Las personas deben ser un entero mayor que 0');
        return;
      }
      if (people > table.capacity) {
        this.formError.set(`La mesa solo admite ${table.capacity} personas`);
        return;
      }
      dto.reservationPeople = people;
    }

    if (time) {
      if (!TIME_PATTERN.test(time)) {
        this.formError.set('La hora debe tener formato HH:mm');
        return;
      }
      dto.reservationTime = time;
    }

    this.formError.set(null);
    this.saving.set(true);
    const ok = await this.tableStore.updateStatus(restaurantId, table.id, dto);
    this.saving.set(false);
    if (ok) this.closeReservation();
  }

  onInput(target: (v: string) => void, event: Event): void {
    target((event.target as HTMLInputElement).value);
  }

  getStatusClass(status: string): string {
    return `badge badge-${status}`;
  }
}
