import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService, ApiResponse } from '../../../core/services/api.service';
import { Branch, BranchStats, BranchListResponse, BranchFormData } from '../../../core/models/branch.model';
import { BranchService as BranchAccessService } from '../../../core/services/branch.service';

@Injectable({
  providedIn: 'root'
})
export class BranchService {
  private readonly ENDPOINT = '/branches';

  constructor(
    private apiService: ApiService,
    private branchAccess: BranchAccessService,
    private router: Router
  ) {}

  /**
   * Get all branches with filters
   * Now uses /branches/accessible to respect branch-level access control
   */
  getBranches(params?: Record<string, unknown>): Observable<BranchListResponse> {
    const requestParams: Record<string, unknown> = { ...(params || {}) };
    const skipPermissionFilter = requestParams['skip_permission_filter'] === true;
    delete requestParams['skip_permission_filter'];

    if (
      !skipPermissionFilter &&
      requestParams['permission'] == null &&
      requestParams['permissions'] == null
    ) {
      const routeFilter = this.currentRoutePermissionFilter();
      if (routeFilter) {
        requestParams['permissions'] = routeFilter.permissions.join(',');
        requestParams['permission_mode'] = routeFilter.permissionMode;
      }
    }

    return this.apiService.get<Branch[]>(`${this.ENDPOINT}/accessible`, requestParams).pipe(
      map((response: any) => {
        // The accessible endpoint returns data directly as an array
        const branches = Array.isArray(response.data) ? response.data : [];
        return {
          success: response.success || true,
          data: branches,
          count: branches.length,
          total: branches.length,
          message: response.message,
          can_view_all_branches: !!response.can_view_all_branches,
          can_select_branch: response.can_select_branch,
          user_branch_id: response.user_branch_id ?? null
        };
      })
    );
  }

  private currentRoutePermissionFilter(): { permissions: string[]; permissionMode: 'any' | 'all' } | null {
    let route = this.router.routerState.snapshot.root;
    let permissions: string | string[] | undefined;
    let permissionMode: 'any' | 'all' = 'any';

    while (route) {
      if (route.data?.['permissions']) {
        permissions = route.data['permissions'] as string | string[];
        permissionMode = route.data['permissionMode'] === 'all' ? 'all' : 'any';
      }
      route = route.firstChild!;
    }

    if (!permissions) {
      return null;
    }

    const list = (Array.isArray(permissions) ? permissions : [permissions])
      .map(permission => String(permission || '').trim())
      .filter(Boolean);

    return list.length ? { permissions: list, permissionMode } : null;
  }

  /**
   * Edit forms keep the record campus in the dropdown even when the current
   * permission is off for that campus. The field stays read-only; save is blocked by the API.
   */
  getBranchesForEdit(includeBranchId?: string | number | null, params?: Record<string, unknown>): Observable<BranchListResponse> {
    const requestParams: Record<string, unknown> = { is_active: true, ...(params || {}) };
    if (includeBranchId != null && includeBranchId !== '') {
      requestParams['include_branch_id'] = includeBranchId;
    }
    return this.getBranches(requestParams);
  }

  /**
   * Get ALL branches (SuperAdmin only - for branch management module)
   * Use this ONLY in branch management pages where admins manage branches
   */
  getAllBranches(params?: Record<string, unknown>): Observable<BranchListResponse> {
    return this.apiService.get<Branch[]>(this.ENDPOINT, params).pipe(
      map(response => ({
        success: response.success,
        data: response.data || [],
        count: response.data?.length || 0,
        total: response.data?.length || 0
      }))
    );
  }

  /**
   * Get branch by ID
   */
  getBranch(id: string | number): Observable<ApiResponse<Branch>> {
    return this.apiService.get<Branch>(`${this.ENDPOINT}/${id}`);
  }

  /**
   * Create new branch
   */
  createBranch(branchData: BranchFormData): Observable<ApiResponse<Branch>> {
    return this.apiService.post<Branch>(this.ENDPOINT, branchData);
  }

  /**
   * Update branch
   */
  updateBranch(id: string | number, branchData: Partial<BranchFormData>): Observable<ApiResponse<Branch>> {
    return this.apiService.put<Branch>(`${this.ENDPOINT}/${id}`, branchData);
  }

  /**
   * Delete branch (soft delete)
   */
  deleteBranch(id: string | number): Observable<ApiResponse<Branch>> {
    return this.apiService.delete<Branch>(`${this.ENDPOINT}/${id}`);
  }

  /**
   * Restore deleted branch
   */
  restoreBranch(id: string | number): Observable<ApiResponse<Branch>> {
    return this.apiService.post<Branch>(`${this.ENDPOINT}/${id}/restore`, {});
  }

  /**
   * Get deleted branches
   */
  getDeletedBranches(params?: Record<string, unknown>): Observable<BranchListResponse> {
    return this.apiService.get<Branch[]>(`${this.ENDPOINT}/deleted`, params).pipe(
      map(response => ({
        success: response.success,
        data: response.data || [],
        count: response.data?.length || 0
      }))
    );
  }

  /**
   * Bulk delete branches
   */
  bulkDelete(branchIds: (string | number)[]): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/bulk-delete`, { branch_ids: branchIds });
  }

  /**
   * Bulk restore branches
   */
  bulkRestore(branchIds: number[]): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/bulk-restore`, { branch_ids: branchIds });
  }

  /**
   * Get branch statistics
   */
  getBranchStats(id: string | number): Observable<ApiResponse<BranchStats>> {
    return this.apiService.get<BranchStats>(`${this.ENDPOINT}/${id}/stats`);
  }

  /**
   * Toggle branch status
   */
  toggleStatus(id: string | number): Observable<ApiResponse> {
    return this.apiService.put(`${this.ENDPOINT}/${id}/toggle-status`, {});
  }

  /**
   * Update branch capacity
   */
  updateCapacity(id: string | number, totalCapacity: number): Observable<ApiResponse> {
    return this.apiService.put(`${this.ENDPOINT}/${id}/capacity`, { total_capacity: totalCapacity });
  }

  /**
   * Get branch hierarchy
   */
  getHierarchy(id?: string | number): Observable<ApiResponse<Branch[]>> {
    const endpoint = id ? `${this.ENDPOINT}/hierarchy/${id}` : `${this.ENDPOINT}/hierarchy`;
    return this.apiService.get<Branch[]>(endpoint);
  }

  /**
   * Get branch locations (for map view)
   */
  getBranchLocations(): Observable<ApiResponse<Branch[]>> {
    return this.apiService.get<Branch[]>(`${this.ENDPOINT}/locations`);
  }

  /**
   * Get comparative analytics
   */
  getComparativeAnalytics(): Observable<ApiResponse> {
    return this.apiService.get(`${this.ENDPOINT}/comparative-analytics`);
  }

  /**
   * Get branch settings
   */
  getBranchSettings(id: string | number): Observable<ApiResponse> {
    return this.apiService.get(`${this.ENDPOINT}/${id}/settings`);
  }

  /**
   * Update branch settings
   */
  updateBranchSettings(id: string | number, settings: Record<string, unknown>): Observable<ApiResponse> {
    return this.apiService.post(`${this.ENDPOINT}/${id}/settings`, settings);
  }
}

