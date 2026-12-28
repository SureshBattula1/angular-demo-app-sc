import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, ApiResponse } from '../../../core/services/api.service';

export interface PromotionBatch {
  id: number;
  batch_id: string;
  school_id?: number;
  branch_id?: number;
  from_academic_year_id?: number;
  to_academic_year_id?: number;
  from_grade: string;
  to_grade: string;
  from_section?: string;
  to_section?: string;
  total_students: number;
  promoted_count: number;
  retained_count: number;
  reverted_count: number;
  total_fees_carried_forward: number;
  status: 'completed' | 'partially_reverted' | 'reverted';
  executed_by?: number;
  reverted_by?: number;
  reverted_at?: string;
  metadata?: any;
  created_at: string;
  updated_at: string;
  branch?: { id: number; name: string; code?: string };
  from_academic_year?: { id: number; name: string };
  to_academic_year?: { id: number; name: string };
  executor?: { id: number; first_name: string; last_name: string };
  reverter?: { id: number; first_name: string; last_name: string };
}

export interface PromotionStudentItem {
  upgrade_id: number;
  student_id: number;
  admission_number: string;
  student_name: string;
  from_grade: string;
  to_grade: string;
  academic_year_from: string;
  academic_year_to: string;
  promotion_status: 'Promoted' | 'Detained' | 'Reverted' | 'Graduated';
  fee_carry_forward_status: string;
  fee_carry_forward_amount: number;
  approved_by_name?: string;
  created_at?: string;
  notes?: any;
}

export interface PromotionBatchDetailsResponse {
  batch: PromotionBatch;
  students: PromotionStudentItem[];
  summary: {
    total_students: number;
    promoted_count: number;
    retained_count: number;
    reverted_count: number;
    total_fees_carried_forward: number;
    status: string;
  };
}

export interface PromotionDashboardStats {
  total_promoted: number;
  total_retained: number;
  total_reverted: number;
  total_fees_carried_forward: number;
  total_batches: number;
  recent_batches: PromotionBatch[];
}

@Injectable({
  providedIn: 'root'
})
export class PromotionService {
  private readonly ENDPOINT = '/students';

  constructor(private apiService: ApiService) {}

  /**
   * Get KPI statistics for the Promotion Dashboard
   */
  getDashboardStats(params?: { branch_id?: number | string; academic_year_id?: number | string }): Observable<ApiResponse<{ data: PromotionDashboardStats }>> {
    return this.apiService.get(`${this.ENDPOINT}/promotion-dashboard-stats`, params);
  }

  /**
   * Get paginated promotion batches
   */
  getPromotionBatches(params?: any): Observable<ApiResponse> {
    return this.apiService.get(`${this.ENDPOINT}/promotion-batches`, params);
  }

  /**
   * Get detailed batch info with student roster
   */
  getPromotionBatch(batchId: string): Observable<ApiResponse<PromotionBatchDetailsResponse>> {
    return this.apiService.get(`${this.ENDPOINT}/promotion-batches/${batchId}`);
  }

  /**
   * Revert an entire promotion batch or specific students within a batch
   */
  revertPromotionBatch(batchId: string, payload?: { student_ids?: number[]; reason?: string }): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/promotion-batches/${batchId}/revert`, payload || {});
  }

  /**
   * Promote students (basic promotion)
   */
  promoteStudents(data: {
    student_ids: (number | string)[];
    from_grade: string;
    to_grade: string;
    to_academic_year_id: number | string;
    from_section?: string;
    to_section?: string;
  }): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/promote`, data);
  }

  /**
   * Promote students with fee handling and carry-forward
   */
  promoteStudentsWithFeeHandling(data: {
    student_ids: (number | string)[];
    from_grade: string;
    to_grade: string;
    to_academic_year_id: number | string;
    from_academic_year_id?: number | string;
    check_eligibility?: boolean;
    from_section?: string;
    to_section?: string;
    batch_id?: string;
    student_sections?: Record<string, string>;
    student_dispositions?: Record<string, 'Promote' | 'Retain'>;
  }): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/promote-with-fee-handling`, data);
  }

  /**
   * Preview promotion impact before executing
   */
  previewPromotion(data: {
    student_ids: (number | string)[];
    from_grade: string;
    to_grade: string;
    to_academic_year_id?: number | string;
    academic_year?: string;
    from_section?: string;
    to_section?: string;
  }): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/preview-promotion`, data);
  }

  /**
   * Revert (unpromote) students back to a previous grade (legacy)
   */
  revertPromotion(data: {
    student_ids: (number | string)[];
    academic_year_id: number | string;
    from_grade: string;
    to_grade: string;
    from_section?: string;
    to_section?: string;
  }): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/revert-promotion`, data);
  }

  /**
   * Get promotion history for a single student
   */
  getPromotionHistory(studentId: string | number): Observable<ApiResponse> {
    return this.apiService.get(`${this.ENDPOINT}/${studentId}/promotion-history`);
  }
}
