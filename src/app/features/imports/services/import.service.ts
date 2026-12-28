import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  ImportModule,
  ImportContext,
  ValidationResult,
  ImportPreview,
  ImportHistory,
  ImportHistoryFilters,
  ImportCommitOptions,
  ImportResult
} from '../../../core/models/import.model';

@Injectable({
  providedIn: 'root'
})
export class ImportService {
  private baseUrl = `${environment.apiUrl}/imports`;

  constructor(private http: HttpClient) {}

  /**
   * Get available import modules
   */
  getModules(): Observable<ImportModule[]> {
    return this.http.get<{success: boolean; data: ImportModule[]}>(`${this.baseUrl}/modules`)
      .pipe(map(response => response.data));
  }

  /**
   * Upload file for import
   */
  uploadFile(entity: string, file: File, context: ImportContext): Observable<{batch_id: string; file_name: string; file_size: number; status: string}> {
    // 🔥 Validate required fields
    if (!file) {
      throw new Error('File is required');
    }
    if (!context.branch_id) {
      throw new Error('Branch ID is required');
    }
    
    // 🔥 For student imports, grade and academic_year are required
    if (entity === 'student') {
      if (!context.grade) {
        throw new Error('Grade is required for student import');
      }
      if (!context.academic_year) {
        throw new Error('Academic year is required for student import');
      }
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('branch_id', context.branch_id.toString());
    
    // Add optional/conditional fields
    if (context.grade) {
      formData.append('grade', context.grade);
    }
    if (context.academic_year) {
      formData.append('academic_year', context.academic_year);
    }
    if (context.academic_year_id) {
      formData.append('academic_year_id', context.academic_year_id.toString());
    }
    if (context.section && context.section.trim() !== '') {
      formData.append('section', context.section);
    }

    return this.http.post<{success: boolean; data: any}>(`${this.baseUrl}/${entity}/upload`, formData)
      .pipe(map(response => response.data));
  }

  /**
   * Validate uploaded import data
   */
  validateImport(entity: string, batchId: string): Observable<ValidationResult> {
    return this.http.post<{success: boolean; data: ValidationResult}>(`${this.baseUrl}/${entity}/validate/${batchId}`, {})
      .pipe(map(response => response.data));
  }

  /**
   * Get preview of validation results
   */
  getPreview(entity: string, batchId: string, page = 1, perPage = 25, status?: 'valid' | 'invalid' | 'all'): Observable<ImportPreview> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('per_page', perPage.toString());

    if (status) {
      params = params.set('status', status);
    }

    return this.http.get<{success: boolean; data: any[]; summary: any; meta: any}>(
      `${this.baseUrl}/${entity}/preview/${batchId}`,
      { params }
    ).pipe(
      map(response => ({
        data: response.data,
        summary: response.summary,
        meta: response.meta
      }))
    );
  }

  /**
   * Assign role to entire import batch
   */
  setBatchRole(entity: string, batchId: string, roleId: number | string, roleName?: string): Observable<any> {
    return this.http.post<{success: boolean; message: string; data: any}>(
      `${this.baseUrl}/${entity}/batch/${batchId}/set-role`,
      { role_id: roleId, role_name: roleName }
    );
  }

  /**
   * Commit import to production
   */
  commitImport(entity: string, batchId: string, options: ImportCommitOptions): Observable<ImportResult> {
    return this.http.post<{success: boolean; data: ImportResult}>(`${this.baseUrl}/${entity}/commit/${batchId}`, options)
      .pipe(map(response => response.data));
  }

  /**
   * Revert a committed import batch back to staging
   */
  revertImport(entity: string, batchId: string): Observable<{success: boolean; message: string; data: any; requires_approval?: boolean}> {
    return this.http.post<{success: boolean; message: string; data: any; requires_approval?: boolean}>(
      `${this.baseUrl}/${entity}/revert/${batchId}`,
      {}
    );
  }

  /**
   * Submit revert approval request (for batches older than 30 days)
   */
  requestRevertApproval(batchId: string, reason: string): Observable<{success: boolean; message: string; data: any}> {
    return this.http.post<{success: boolean; message: string; data: any}>(
      `${this.baseUrl}/revert-requests/${batchId}/request`,
      { reason }
    );
  }

  /**
   * Get pending revert approval requests (Super Admin)
   */
  getPendingRevertRequests(): Observable<{success: boolean; data: ImportHistory[]}> {
    return this.http.get<{success: boolean; data: ImportHistory[]}>(
      `${this.baseUrl}/revert-requests/pending`
    );
  }

  /**
   * Approve revert request (Super Admin)
   */
  approveRevertRequest(batchId: string, remarks?: string): Observable<{success: boolean; message: string; data: any}> {
    return this.http.post<{success: boolean; message: string; data: any}>(
      `${this.baseUrl}/revert-requests/${batchId}/approve`,
      { remarks }
    );
  }

  /**
   * Reject revert request (Super Admin)
   */
  rejectRevertRequest(batchId: string, reason: string): Observable<{success: boolean; message: string; data: any}> {
    return this.http.post<{success: boolean; message: string; data: any}>(
      `${this.baseUrl}/revert-requests/${batchId}/reject`,
      { reason }
    );
  }

  /**
   * Cancel import
   */
  cancelImport(entity: string, batchId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${entity}/cancel/${batchId}`);
  }

  /**
   * Get import history with advanced filters
   */
  getHistory(page = 1, perPage = 25, filters?: ImportHistoryFilters): Observable<{data: ImportHistory[]; meta: any}> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('per_page', perPage.toString());

    if (filters) {
      if (filters.search) {
        params = params.set('search', filters.search);
      }
      if (filters.branch_id !== undefined && filters.branch_id !== null && filters.branch_id !== '') {
        params = params.set('branch_id', filters.branch_id.toString());
      }
      if (filters.entity_type && filters.entity_type !== 'all') {
        params = params.set('entity_type', filters.entity_type);
      }
      if (filters.status && filters.status !== 'all') {
        params = params.set('status', filters.status);
      }
      if (filters.date_from) {
        params = params.set('date_from', filters.date_from);
      }
      if (filters.date_to) {
        params = params.set('date_to', filters.date_to);
      }
      if (filters.days) {
        params = params.set('days', filters.days.toString());
      }
    }

    return this.http.get<{success: boolean; data: ImportHistory[]; meta: any}>(`${this.baseUrl}/history`, { params })
      .pipe(map(response => ({
        data: response.data,
        meta: response.meta
      })));
  }

  /**
   * Get single import batch details
   */
  getBatchDetails(batchId: string): Observable<ImportHistory> {
    return this.http.get<{success: boolean; data: ImportHistory}>(`${this.baseUrl}/batch/${batchId}`)
      .pipe(map(response => response.data));
  }

  /**
   * Download template
   */
  downloadTemplate(entity: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/template/${entity}`, { responseType: 'blob' });
  }

  /**
   * Download failed rows as Excel
   */
  downloadFailedRows(entity: string, batchId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${entity}/failed-export/${batchId}`, { responseType: 'blob' });
  }

  /**
   * Update an individual staging record
   */
  updateRecord(entity: string, recordId: number, data: any): Observable<{success: boolean; data: any; summary: any; message: string}> {
    return this.http.patch<{success: boolean; data: any; summary: any; message: string}>(
      `${this.baseUrl}/${entity}/record/${recordId}`,
      data
    );
  }

  /**
   * Helper to download blob as file
   */
  downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.URL.revokeObjectURL(url);
  }
}

