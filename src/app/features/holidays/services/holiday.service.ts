import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiService, ApiResponse } from '../../../core/services/api.service';
import { Holiday, HolidayFormData } from '../../../core/models/holiday.model';
import { EventService, Event as SchoolEvent } from '../../../features/events/services/event.service';

@Injectable({
  providedIn: 'root'
})
export class HolidayService {
  private readonly ENDPOINT = '/holidays';

  constructor(
    private apiService: ApiService,
    private eventService: EventService
  ) {}

  mapEventToHoliday(event: SchoolEvent): Holiday {
    const date = (event as any).event_date || event.start_date;
    return {
      id: `event-${event.id}`,
      branch_id: event.branch_id,
      title: event.title,
      description: event.description,
      start_date: date,
      end_date: event.end_date || date,
      type: 'Event',
      color: '#16A085',
      is_recurring: false,
      is_active: event.is_active,
      source: 'event',
      branch: event.branch
    };
  }

  withEvents(holidays: Holiday[], params?: Record<string, unknown>): Observable<Holiday[]> {
    return this.eventService.getEvents({ per_page: 200, ...(params || {}) }).pipe(
      map((response) => {
        const events = Array.isArray(response.data) ? response.data : [];
        return [...holidays, ...events.map((event) => this.mapEventToHoliday(event))];
      }),
      catchError(() => of(holidays))
    );
  }

  /**
   * Get all holidays
   */
  getHolidays(params?: Record<string, unknown>): Observable<ApiResponse<Holiday[]>> {
    return this.apiService.get<Holiday[]>(this.ENDPOINT, params);
  }

  /**
   * Get single holiday
   */
  getHoliday(id: string | number): Observable<ApiResponse<Holiday>> {
    return this.apiService.get<Holiday>(`${this.ENDPOINT}/${id}`);
  }

  /**
   * Create new holiday
   */
  createHoliday(data: HolidayFormData): Observable<ApiResponse<Holiday>> {
    return this.apiService.post<Holiday>(this.ENDPOINT, data);
  }

  /**
   * Update holiday
   */
  updateHoliday(id: string | number, data: Partial<HolidayFormData>): Observable<ApiResponse<Holiday>> {
    return this.apiService.put<Holiday>(`${this.ENDPOINT}/${id}`, data);
  }

  /**
   * Delete holiday
   */
  deleteHoliday(id: string | number): Observable<ApiResponse> {
    return this.apiService.delete(`${this.ENDPOINT}/${id}`);
  }

  /**
   * Get upcoming holidays
   */
  getUpcoming(limit?: number): Observable<ApiResponse<Holiday[]>> {
    const params = limit ? { limit } : {};
    return this.apiService.get<Holiday[]>(`${this.ENDPOINT}/upcoming`, params);
  }

  /**
   * Get calendar data for specific month
   */
  getCalendarData(year: number, month: number): Observable<ApiResponse<Holiday[]>> {
    return this.apiService.get<Holiday[]>(`${this.ENDPOINT}/calendar/${year}/${month}`);
  }
}

