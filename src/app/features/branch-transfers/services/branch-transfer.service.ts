import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, ApiResponse } from '../../../core/services/api.service';

export interface BranchTransfer {
  id: number | string;
  user_id?: number | string;
  from_branch_id: number | string;
  to_branch_id: number | string;
  transfer_type?: 'Student' | 'Teacher' | 'Staff';
  student_id?: number | string;
  student_grade?: string | null;
  student_section?: string | null;
  requires_destination_class?: boolean;
  effective_date?: string;
  transfer_date: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed' | 'Cancelled';
  approved_by?: number;
  approved_at?: string;
  completed_at?: string;
  remarks?: string;
  created_at?: string;
  updated_at?: string;
  student?: any;
  user?: { first_name?: string; last_name?: string; email?: string };
  fromBranch?: any;
  toBranch?: any;
  from_branch?: any;
  to_branch?: any;
  approver?: any;
}

export interface BranchTransferStatistics {
  total_transfers: number;
  pending: number;
  approved: number;
  rejected: number;
  completed: number;
  cancelled: number;
}

@Injectable({
  providedIn: 'root'
})
export class BranchTransferService {
  private readonly ENDPOINT = '/branch-transfers';

  constructor(private apiService: ApiService) {}

  /**
   * Get all branch transfers
   */
  getTransfers(params?: Record<string, unknown>): Observable<ApiResponse<BranchTransfer[]>> {
    return this.apiService.get<BranchTransfer[]>(this.ENDPOINT, params);
  }

  /**
   * Get transfer statistics
   */
  getStatistics(params?: Record<string, unknown>): Observable<ApiResponse<BranchTransferStatistics>> {
    return this.apiService.get<BranchTransferStatistics>(`${this.ENDPOINT}/statistics`, params);
  }

  /**
   * Get transfer by ID
   */
  getTransfer(id: number | string): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.get<BranchTransfer>(`${this.ENDPOINT}/${id}`);
  }

  /**
   * Create new transfer request
   */
  createTransfer(transferData: Partial<BranchTransfer>): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.post<BranchTransfer>(this.ENDPOINT, transferData);
  }

  /**
   * Approve transfer
   */
  approveTransfer(id: number | string, remarks?: string): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.post<BranchTransfer>(`${this.ENDPOINT}/${id}/approve`, { remarks });
  }

  /**
   * Reject transfer
   */
  rejectTransfer(id: number | string, remarks?: string): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.post<BranchTransfer>(`${this.ENDPOINT}/${id}/reject`, { remarks });
  }

  /**
   * Complete transfer
   */
  completeTransfer(
    id: number | string,
    payload?: { remarks?: string; destination_grade?: string; destination_section?: string }
  ): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.post<BranchTransfer>(`${this.ENDPOINT}/${id}/complete`, payload || {});
  }

  /**
   * Cancel transfer
   */
  cancelTransfer(id: number | string, remarks?: string): Observable<ApiResponse<BranchTransfer>> {
    return this.apiService.post<BranchTransfer>(`${this.ENDPOINT}/${id}/cancel`, { remarks });
  }
}

