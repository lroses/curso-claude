import { Injectable, inject } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { Observable } from 'rxjs'
import { API_URL } from '@resttek/web-shared'
import { ReservationLookup, Table } from '../models/table.model'

@Injectable({ providedIn: 'root' })
export class TableService {
  private readonly http = inject(HttpClient)
  private readonly apiUrl = inject(API_URL)

  private baseUrl(restaurantId: string): string {
    return `${this.apiUrl}/restaurants/${encodeURIComponent(restaurantId)}/tables`
  }

  getAll(restaurantId: string): Observable<Table[]> {
    return this.http.get<Table[]>(this.baseUrl(restaurantId))
  }

  getReservation(restaurantId: string, code: string): Observable<ReservationLookup> {
    const normalized = code.trim().toUpperCase()
    return this.http.get<ReservationLookup>(
      `${this.baseUrl(restaurantId)}/by-reservation/${encodeURIComponent(normalized)}`
    )
  }

  occupyByTable(restaurantId: string, tableId: string, people?: number): Observable<Table> {
    const body: { tableId: string; people?: number } = { tableId }
    if (people !== undefined && people > 0) {
      body.people = people
    }
    return this.http.post<Table>(`${this.baseUrl(restaurantId)}/occupy`, body)
  }

  occupyByReservation(restaurantId: string, code: string): Observable<Table> {
    return this.http.post<Table>(`${this.baseUrl(restaurantId)}/occupy`, {
      reservationCode: code.trim().toUpperCase()
    })
  }
}
