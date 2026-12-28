import { Injectable, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, tap, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from './company-api.service';

export interface CompanyAdmin {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  user_type: 'CompanyAdmin' | 'SupportStaff';
  company_id: number;
  avatar?: string;
  is_active: boolean;
  company?: {
    id: number;
    name: string;
    code: string;
  };
}

export interface CompanyLoginCredentials {
  email: string;
  password: string;
  captcha_id?: string;
  captcha_code?: string;
}

export interface CompanyLoginResponse extends ApiResponse<CompanyAdmin> {
  user: CompanyAdmin;
  company: CompanyAdmin['company'];
  access_token: string;
  token_type: string;
  expires_in: string;
}

@Injectable({
  providedIn: 'root'
})
export class CompanyAuthService {
  private readonly TOKEN_KEY = 'company_portal_token';
  private readonly USER_KEY = 'company_admin_user';
  
  // Signals for reactive state management
  public currentUser = signal<CompanyAdmin | null>(null);
  public isAuthenticated = signal<boolean>(false);
  
  // BehaviorSubject for compatibility
  private currentUserSubject = new BehaviorSubject<CompanyAdmin | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private sessionSettled = false;
  private markSessionReady: () => void = () => undefined;
  private readonly sessionReady: Promise<void>;

  private http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/company-portal`;

  constructor(
    private router: Router
  ) {
    this.sessionReady = new Promise(resolve => {
      this.markSessionReady = () => {
        if (!this.sessionSettled) {
          this.sessionSettled = true;
          resolve();
        }
      };
    });
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.restoreSession();
  }

  /**
   * Resolves after the company cookie session check finishes.
   * Guards must wait so a refresh is not treated as logged out.
   */
  whenReady(): Promise<void> {
    return this.sessionReady;
  }

  /**
   * Company Admin Login - Separate from school user login
   */
  login(credentials: CompanyLoginCredentials): Observable<CompanyLoginResponse> {
    return this.http.post<any>(`${this.baseUrl}/login`, credentials, {
      withCredentials: true,
      headers: { 'X-Client': 'web' }
    }).pipe(
      map(response => {
        // Handle both ApiResponse format and direct response format
        if (response.success && response.data) {
          return {
            success: true,
            user: response.data.user || response.data,
            company: response.data.company,
            access_token: response.data.access_token || response.access_token,
            token_type: response.data.token_type || response.token_type || 'Bearer',
            expires_in: response.data.expires_in || response.expires_in
          } as CompanyLoginResponse;
        } else if (response.access_token) {
          return {
            success: true,
            user: response.user,
            company: response.company,
            access_token: response.access_token,
            token_type: response.token_type || 'Bearer',
            expires_in: response.expires_in
          } as CompanyLoginResponse;
        }
        return response as CompanyLoginResponse;
      }),
      tap(response => {
        if (response.success && response.access_token && response.user) {
          this.setSession(response);
        }
      })
    );
  }

  /**
   * Get current company admin
   */
  me(): Observable<ApiResponse<CompanyAdmin>> {
    const headers = this.getHeaders();
    return this.http.get<ApiResponse<CompanyAdmin>>(`${this.baseUrl}/auth/me`, { headers, withCredentials: true }).pipe(
      tap(response => {
        const user = response.data || (response as { user?: CompanyAdmin }).user;
        if (response.success && user) {
          this.currentUser.set(user);
          this.currentUserSubject.next(user);
          this.saveUserToStorage(user);
        }
      })
    );
  }

  /**
   * Logout company admin
   */
  logout(): Observable<ApiResponse<void>> {
    const headers = this.getHeaders();
    return this.http.post<ApiResponse<void>>(`${this.baseUrl}/auth/logout`, {}, { headers, withCredentials: true }).pipe(
      tap(() => {
        this.clearSession();
        this.router.navigate(['/company-portal/login']);
      })
    );
  }

  /**
   * Update company admin profile
   */
  updateProfile(data: Partial<CompanyAdmin>): Observable<ApiResponse<CompanyAdmin>> {
    const headers = this.getHeaders();
    return this.http.put<ApiResponse<CompanyAdmin>>(`${this.baseUrl}/auth/profile`, data, { headers, withCredentials: true }).pipe(
      tap(response => {
        if (response.success && response.data) {
          this.currentUser.set(response.data);
          this.currentUserSubject.next(response.data);
          this.saveUserToStorage(response.data);
        }
      })
    );
  }

  /**
   * Change password
   */
  changePassword(currentPassword: string, newPassword: string): Observable<ApiResponse<void>> {
    const headers = this.getHeaders();
    return this.http.put<ApiResponse<void>>(`${this.baseUrl}/auth/change-password`, {
      current_password: currentPassword,
      password: newPassword,
      password_confirmation: newPassword
    }, { headers, withCredentials: true });
  }

  /**
   * Get headers with authentication token
   */
  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    return headers;
  }

  /**
   * Set session after login
   */
  private setSession(response: CompanyLoginResponse): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUser.set(response.user);
    this.currentUserSubject.next(response.user);
    this.isAuthenticated.set(true);
    this.saveUserToStorage(response.user);
    this.markSessionReady();
  }

  /**
   * Clear session
   */
  private clearSession(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUser.set(null);
    this.currentUserSubject.next(null);
    this.isAuthenticated.set(false);
  }

  /**
   * Get token
   */
  getToken(): string | null {
    return null;
  }

  /**
   * Check if authenticated
   */
  checkAuth(): boolean {
    const hasUser = this.currentUser() !== null;
    this.isAuthenticated.set(hasUser);
    return hasUser;
  }

  /**
   * Load user from storage
   */
  private restoreSession(): void {
    if (!window.location.pathname.startsWith('/company-portal')) {
      this.markSessionReady();
      return;
    }
    this.me().subscribe({
      next: (response) => {
        if (response.success && (response.data || (response as { user?: CompanyAdmin }).user)) {
          this.isAuthenticated.set(true);
        }
        this.markSessionReady();
      },
      error: () => {
        this.currentUser.set(null);
        this.currentUserSubject.next(null);
        this.isAuthenticated.set(false);
        this.markSessionReady();
      }
    });
  }

  /**
   * Save user to storage
   */
  private saveUserToStorage(_user: CompanyAdmin): void {
    localStorage.removeItem(this.USER_KEY);
  }
}

