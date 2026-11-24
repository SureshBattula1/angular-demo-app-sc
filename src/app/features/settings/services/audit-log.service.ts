import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService, ApiResponse } from '../../../core/services/api.service';
import { environment } from '../../../../environments/environment';

export interface AuditLogItem {
  id: number | string;
  uuid: string;
  company_id?: number | null;
  school_id?: number | null;
  branch_id?: number | string | null;
  academic_year_id?: number | string | null;
  user_id?: number | string | null;
  user_name?: string | null;
  user_email?: string | null;
  user_role?: string | null;
  impersonator_id?: number | string | null;
  module: string;
  action: string;
  severity: 'info' | 'warning' | 'critical';
  description: string;
  auditable_type?: string | null;
  auditable_id?: string | null;
  record_label?: string | null;
  old_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
  changed_fields?: string[] | null;
  metadata?: Record<string, any> | null;
  request_method?: string | null;
  request_url?: string | null;
  route_name?: string | null;
  status_code?: number | null;
  duration_ms?: number | null;
  ip_address?: string | null;
  user_agent?: string | null;
  device_info?: string | null;
  signature_hash?: string | null;
  signature_valid?: boolean;
  created_at: string;
  branch?: { id: number | string; name: string; code?: string } | null;
  academic_year?: { id: number | string; name: string } | null;
  entity_timeline?: AuditLogItem[];
}

export interface AuditLogStats {
  total_events: number;
  today_events: number;
  critical_events: number;
  warning_events: number;
  unique_actors: number;
  top_module: string;
  by_action: { action: string; count: number }[];
  by_module: { module: string; count: number }[];
}

export interface AuditLogFilterOptions {
  modules: string[];
  actions: string[];
  roles: string[];
  actors: { user_id: number | string; user_name: string; user_role: string }[];
}

@Injectable({
  providedIn: 'root'
})
export class AuditLogService {
  private readonly endpoint = '/audit-logs';
  private readonly baseUrl = (environment.apiUrl || 'http://localhost:8000/api').replace(/\/$/, '');

  constructor(
    private api: ApiService,
    private http: HttpClient
  ) {}

  getList(params?: Record<string, any>): Observable<ApiResponse<AuditLogItem[]>> {
    return this.api.get<AuditLogItem[]>(this.endpoint, params);
  }

  getStats(params?: Record<string, any>): Observable<ApiResponse<AuditLogStats>> {
    return this.api.get<AuditLogStats>(`${this.endpoint}/stats`, params);
  }

  getFilterOptions(): Observable<ApiResponse<AuditLogFilterOptions>> {
    return this.api.get<AuditLogFilterOptions>(`${this.endpoint}/filters`);
  }

  getById(id: number | string): Observable<ApiResponse<AuditLogItem>> {
    return this.api.get<AuditLogItem>(`${this.endpoint}/${id}`);
  }

  exportCsv(params?: Record<string, any>): Observable<Blob> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(k => {
        const v = params[k];
        if (v !== null && v !== undefined && v !== '') {
          httpParams = httpParams.set(k, String(v));
        }
      });
    }
    return this.http.get(`${this.baseUrl}${this.endpoint}/export`, {
      params: httpParams,
      responseType: 'blob',
      withCredentials: true
    });
  }
}
