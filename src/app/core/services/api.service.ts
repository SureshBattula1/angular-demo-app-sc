import { Injectable } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { GLOBAL_LOADER, LoaderRequestOptions } from '../loader/loader-context';

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  user?: T;
  access_token?: string;
  token_type?: string;
  expires_in?: string;
  errors?: Record<string, string[]>;
  error?: string;
  meta?: {
    current_page?: number;
    per_page?: number;
    total?: number;
    last_page?: number;
    from?: number | null;
    to?: number | null;
    has_more_pages?: boolean;
  };
  count?: number;
}

/** Optional per-call settings shared by every ApiService method. */
export interface ApiRequestOptions {
  headers?: Record<string, string>;
  /** Global loader control: `false` skips it, or pass a custom caption. */
  loader?: false | LoaderRequestOptions;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly API_URL = environment.apiUrl || 'http://localhost:8000/api';

  constructor(private http: HttpClient) {}

  /**
   * Build the full URL by properly joining the base URL and endpoint
   */
  private buildUrl(endpoint: string): string {
    const base = this.API_URL.endsWith('/') ? this.API_URL.slice(0, -1) : this.API_URL;
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${base}${path}`;
  }

  /**
   * GET request
   */
  get<T>(endpoint: string, params?: Record<string, unknown>, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    const httpParams = this.buildParams(params);
    return this.http.get<ApiResponse<T>>(this.buildUrl(endpoint), { 
      params: httpParams,
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  /**
   * POST request
   */
  post<T>(endpoint: string, body: unknown, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(this.buildUrl(endpoint), body, {
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  /**
   * PUT request
   */
  put<T>(endpoint: string, body: unknown, params?: Record<string, unknown>, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    const httpParams = this.buildParams(params);
    return this.http.put<ApiResponse<T>>(this.buildUrl(endpoint), body, {
      params: httpParams,
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  /**
   * DELETE request
   */
  delete<T>(endpoint: string, params?: Record<string, unknown>, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    const httpParams = this.buildParams(params);
    return this.http.delete<ApiResponse<T>>(this.buildUrl(endpoint), {
      params: httpParams,
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  /**
   * PATCH request
   */
  patch<T>(endpoint: string, body: unknown, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    return this.http.patch<ApiResponse<T>>(this.buildUrl(endpoint), body, {
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  /**
   * Upload file
   */
  upload<T>(endpoint: string, formData: FormData, options?: ApiRequestOptions): Observable<ApiResponse<T>> {
    // Content-Type is left to the browser for FormData (includes boundary).
    return this.http.post<ApiResponse<T>>(this.buildUrl(endpoint), formData, {
      withCredentials: true,
      ...this.requestExtras(options)
    });
  }

  private requestExtras(options?: ApiRequestOptions): { headers?: Record<string, string>; context?: HttpContext } {
    const extras: { headers?: Record<string, string>; context?: HttpContext } = {};
    if (options?.headers) {
      extras.headers = options.headers;
    }
    if (options?.loader !== undefined) {
      const loader: LoaderRequestOptions = options.loader === false ? { silent: true } : options.loader;
      extras.context = new HttpContext().set(GLOBAL_LOADER, loader);
    }
    return extras;
  }

  /**
   * Build HTTP params from object
   */
  private buildParams(params?: Record<string, unknown>): HttpParams {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        const value = params[key];
        if (value !== null && value !== undefined) {
          httpParams = httpParams.set(key, String(value));
        }
      });
    }
    return httpParams;
  }
}
