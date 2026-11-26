import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, ApiResponse } from '../../../core/services/api.service';

export type TimetableScheduleMode = 'weekly' | 'daily';

export type TimetableWeekday =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export const TIMETABLE_WEEKDAYS: TimetableWeekday[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

export interface TimetableSubjectRef {
  id: string | number;
  name: string;
  code?: string;
}

export interface TimetableTeacherRef {
  id: string | number;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  employee_id?: string;
}

export interface TimetableTeacherOption {
  id: string | number;
  user_id: string | number;
  teacher_record_id?: string | number | null;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  employee_id?: string | null;
  category_type?: string | null;
  designation?: string | null;
  label: string;
}

export interface TimetableBranchRef {
  id: string | number;
  name: string;
  code?: string;
}

export interface TimetableAcademicYearRef {
  id: string | number;
  name: string;
}

export interface Timetable {
  id: string | number;
  branch_id: string | number;
  grade: string;
  grade_level?: string | null;
  section: string;
  academic_year?: string;
  academic_year_id?: string | number | null;
  schedule_mode: TimetableScheduleMode;
  is_default_weekly: boolean;
  effective_date?: string | null;
  active_days?: string[] | null;
  day: string;
  day_order?: number;
  period_number: number;
  start_time: string;
  end_time: string;
  duration_minutes?: number | null;
  subject_id: string | number;
  teacher_id?: string | number | null;
  room_number?: string | null;
  is_active: boolean;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  subject?: TimetableSubjectRef | null;
  teacher?: TimetableTeacherRef | null;
  branch?: TimetableBranchRef | null;
  academicYear?: TimetableAcademicYearRef | null;
  academic_year_rel?: TimetableAcademicYearRef | null;
}

export interface TimetableClassSummary {
  id: string | number;
  branch_id: string | number;
  branch?: TimetableBranchRef | null;
  grade: string;
  section: string;
  academic_year_id?: string | number | null;
  academic_year?: string | null;
  active_days?: string[];
  weekly_periods_count: number;
  daily_overrides_count: number;
  subjects_count: number;
  teachers_count: number;
  room_number?: string | null;
  is_active: boolean;
  updated_at?: string;
}

export interface TimetableWritePayload {
  branch_id: string | number;
  grade: string;
  section: string;
  academic_year_id?: string | number | null;
  academic_year?: string;
  schedule_mode: TimetableScheduleMode;
  is_default_weekly?: boolean;
  effective_date?: string | null;
  active_days?: string[] | null;
  day?: string;
  day_order?: number;
  period_number: number;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number | null;
  subject_id: string | number;
  teacher_id?: string | number | null;
  teacher_record_id?: string | number | null;
  room_number?: string | null;
  is_active?: boolean;
  notes?: string | null;
}

export interface TimetableBulkPeriodItem {
  id?: string | number | null;
  day?: string;
  period_number: number;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number | null;
  subject_id: string | number;
  teacher_id?: string | number | null;
  teacher_record_id?: string | number | null;
  room_number?: string | null;
  is_active?: boolean;
  notes?: string | null;
}

export interface TimetableBulkUpsertPayload {
  branch_id: string | number;
  grade: string;
  section: string;
  academic_year_id?: string | number | null;
  academic_year?: string;
  schedule_mode: TimetableScheduleMode;
  is_default_weekly?: boolean;
  effective_date?: string | null;
  active_days?: string[] | null;
  replace_scope?: boolean;
  periods: TimetableBulkPeriodItem[];
}

export interface TimetableBulkUpsertSummary {
  saved_count: number;
  created: number;
  updated: number;
  deleted: number;
}

export interface TimetableBulkUpsertResponse extends ApiResponse<Timetable[]> {
  summary?: TimetableBulkUpsertSummary;
}

export interface ClassTimetableData {
  grade: string;
  section: string;
  branch_id?: string | number | null;
  branch?: TimetableBranchRef | null;
  academic_year?: string;
  academic_year_id?: string | number | null;
  active_days?: string[];
  effective_date?: string | null;
  override_weekday?: string | null;
  has_daily_override?: boolean;
  schedule: Record<string, Timetable[]>;
  daily_overrides_by_date?: Record<string, Timetable[]>;
}

export type ClassTimetableResponse = ApiResponse<ClassTimetableData>;

@Injectable({
  providedIn: 'root'
})
export class TimetableService {
  private readonly ENDPOINT = '/timetables';

  constructor(private apiService: ApiService) {}

  getTimetables(params?: Record<string, unknown>): Observable<ApiResponse<Timetable[]>> {
    return this.apiService.get<Timetable[]>(this.ENDPOINT, params);
  }

  getTeacherOptions(params?: Record<string, unknown>): Observable<ApiResponse<TimetableTeacherOption[]>> {
    return this.apiService.get<TimetableTeacherOption[]>(`${this.ENDPOINT}/teacher-options`, params);
  }

  getTimetableClasses(params?: Record<string, unknown>): Observable<ApiResponse<TimetableClassSummary[]>> {
    return this.apiService.get<TimetableClassSummary[]>(this.ENDPOINT, {
      ...params,
      group_by: 'class'
    });
  }

  getTimetable(id: string | number): Observable<ApiResponse<Timetable>> {
    return this.apiService.get<Timetable>(`${this.ENDPOINT}/${id}`);
  }

  getTimetableByClass(
    grade: string,
    section: string,
    params?: Record<string, unknown>
  ): Observable<ClassTimetableResponse> {
    return this.apiService.get<ClassTimetableData>(
      `${this.ENDPOINT}/class/${encodeURIComponent(grade)}/${encodeURIComponent(section)}`,
      params
    );
  }

  createTimetable(payload: TimetableWritePayload): Observable<ApiResponse<Timetable>> {
    return this.apiService.post<Timetable>(this.ENDPOINT, payload);
  }

  updateTimetable(id: string | number, payload: Partial<TimetableWritePayload>): Observable<ApiResponse<Timetable>> {
    return this.apiService.put<Timetable>(`${this.ENDPOINT}/${id}`, payload);
  }

  bulkUpsertTimetable(payload: TimetableBulkUpsertPayload): Observable<TimetableBulkUpsertResponse> {
    return this.apiService.post<Timetable[]>(
      `${this.ENDPOINT}/bulk-upsert`,
      payload
    ) as Observable<TimetableBulkUpsertResponse>;
  }

  deleteTimetable(id: string | number): Observable<ApiResponse<unknown>> {
    return this.apiService.delete(`${this.ENDPOINT}/${id}`);
  }

  deleteClassTimetable(
    grade: string,
    section: string,
    params?: Record<string, unknown>
  ): Observable<ApiResponse<unknown>> {
    return this.apiService.delete(
      `${this.ENDPOINT}/class/${encodeURIComponent(grade)}/${encodeURIComponent(section)}`,
      params
    );
  }
}
