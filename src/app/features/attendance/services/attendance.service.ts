import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  StudentAttendance,
  TeacherAttendance,
  AttendanceFilters,
  BulkAttendanceRequest
} from '../../../core/models/attendance.model';
import { ApiResponse } from '../../../core/services/api.service';

@Injectable({
  providedIn: 'root'
})
export class AttendanceService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/attendance`;

  /**
   * Get attendance records with filters (server-side pagination)
   */
  getAttendance(filters?: AttendanceFilters): Observable<ApiResponse<(StudentAttendance | TeacherAttendance)[]>> {
    let params = new HttpParams();
    
    if (filters) {
      Object.keys(filters).forEach(key => {
        const value = filters[key as keyof AttendanceFilters];
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, String(value));
        }
      });
    }

    return this.http.get<ApiResponse<(StudentAttendance | TeacherAttendance)[]>>(
      this.apiUrl,
      { params }
    );
  }

  /**
   * Get attendance by ID
   */
  getAttendanceById(id: string | number, type?: 'student' | 'teacher'): Observable<ApiResponse<StudentAttendance | TeacherAttendance>> {
    let params = new HttpParams();
    if (type) {
      params = params.set('type', type);
    }
    return this.http.get<ApiResponse<StudentAttendance | TeacherAttendance>>(
      `${this.apiUrl}/${id}`,
      { params }
    );
  }

  /**
   * Update attendance record
   */
  updateAttendance(id: string | number, data: Partial<StudentAttendance | TeacherAttendance> & { type?: 'student' | 'teacher' }): Observable<ApiResponse<StudentAttendance | TeacherAttendance>> {
    return this.http.put<ApiResponse<StudentAttendance | TeacherAttendance>>(
      `${this.apiUrl}/${id}`,
      data
    );
  }

  /**
   * Mark bulk attendance (optimized)
   */
  markBulkAttendance(bulkData: BulkAttendanceRequest): Observable<ApiResponse<{ marked: number; errors: string[] }>> {
    return this.http.post<ApiResponse<{ marked: number; errors: string[] }>>(
      `${this.apiUrl}/bulk`,
      bulkData
    );
  }

  /**
   * Get class attendance
   */
  getClassAttendance(grade: string, section: string, date?: string): Observable<ApiResponse<{ data: StudentAttendance[]; meta: Record<string, unknown> }>> {
    let params = new HttpParams();
    
    if (date) {
      params = params.set('date', date);
    }

    return this.http.get<ApiResponse<{ data: StudentAttendance[]; meta: Record<string, unknown> }>>(
      `${this.apiUrl}/class/${grade}/${section}`,
      { params }
    );
  }

  getStudentAttendanceOverview(studentId: string | number): Observable<ApiResponse<{
    current_year: {
      percentage: number;
      present: number;
      absent: number;
      total_days: number;
      academic_year_id?: number | null;
      academic_year_name?: string | null;
    };
    by_month: {
      month: string;
      month_label: string;
      absent: number;
      present: number;
      total_days: number;
    }[];
  }>> {
    return this.http.get<ApiResponse<{
      current_year: {
        percentage: number;
        present: number;
        absent: number;
        total_days: number;
        academic_year_id?: number | null;
        academic_year_name?: string | null;
      };
      by_month: {
        month: string;
        month_label: string;
        absent: number;
        present: number;
        total_days: number;
      }[];
    }>>(`${this.apiUrl}/student/${studentId}/overview`);
  }

  /**
   * Get student attendance history
   */
  getStudentAttendance(studentId: string | number, filters?: { from_date?: string; to_date?: string }): Observable<ApiResponse<{ data: StudentAttendance[]; summary: any }>> {
    let params = new HttpParams();
    
    if (filters?.from_date) {
      params = params.set('from_date', filters.from_date);
    }
    if (filters?.to_date) {
      params = params.set('to_date', filters.to_date);
    }

    return this.http.get<ApiResponse<{ data: StudentAttendance[]; summary: any }>>(
      `${this.apiUrl}/student/${studentId}`,
      { params }
    );
  }

  /**
   * Get teacher attendance history
   */
  getTeacherAttendance(teacherId: string | number, filters?: { from_date?: string; to_date?: string }): Observable<ApiResponse<{ data: TeacherAttendance[]; summary: any }>> {
    let params = new HttpParams();
    
    if (filters?.from_date) {
      params = params.set('from_date', filters.from_date);
    }
    if (filters?.to_date) {
      params = params.set('to_date', filters.to_date);
    }

    return this.http.get<ApiResponse<{ data: TeacherAttendance[]; summary: any }>>(
      `${this.apiUrl}/teacher/${teacherId}`,
      { params }
    );
  }

  /**
   * Generate attendance report
   */
  getReport(filters: {
    type: 'student' | 'teacher';
    from_date: string;
    to_date: string;
    branch_id?: number;
    grade?: string;
    section?: string;
  }): Observable<ApiResponse<any>> {
    let params = new HttpParams();
    
    Object.keys(filters).forEach(key => {
      const value = filters[key as keyof typeof filters];
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<ApiResponse<any>>(
      `${this.apiUrl}/report`,
      { params }
    );
  }

  /**
   * Get today's attendance dashboard data
   * Similar to fee payments dashboard
   */
  getTodayAttendance(filters?: Record<string, any>): Observable<ApiResponse<any>> {
    let params = new HttpParams();
    
    if (filters) {
      Object.keys(filters).forEach(key => {
        const value = filters[key];
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, String(value));
        }
      });
    }

    return this.http.get<ApiResponse<any>>(
      `${this.apiUrl}/dashboard`,
      { params }
    );
  }
}


