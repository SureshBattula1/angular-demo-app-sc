import { Injectable, signal, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, BehaviorSubject, tap, catchError, of, map } from 'rxjs';
import { ApiService, ApiResponse } from './api.service';
import { PermissionService } from './permission.service';
import { BranchService } from './branch.service';
import { UserPreferenceService } from './user-preference.service';
import { ThemeService } from './theme.service';
import { AcademicYearContextService } from './academic-year-context.service';

export interface User {
  id: string | number;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  mobile?: string;
  role: 'SuperAdmin' | 'BranchAdmin' | 'Admin' | 'Teacher' | 'Student' | 'Staff' | 'Accountant' | 'Driver';
  branch_id?: string | number;
  branch?: unknown;
  avatar?: string;
  is_active: boolean;
  last_login?: string;
  full_name?: string;
  permissions?: string[];
  enabled_features?: Record<string, boolean>;
  enabled_permissions?: Record<string, boolean>;
  transportDriver?: unknown;
}

export interface LoginCredentials {
  email: string;
  password: string;
  captcha_id?: string;
  captcha_code?: string;
}

export interface LoginResponse extends ApiResponse<User> {
  user?: User;
  access_token?: string;
  token_type?: string;
  expires_in?: string;
  captcha_required?: boolean;
  captcha_id?: string;
  captcha_image?: string;
  retry_after?: number;
}

export interface RegisterData {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  role: string;
  branch_id: number;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly TOKEN_KEY = 'auth_token';
  private readonly USER_KEY = 'current_user';
  
  // Signals for reactive state management
  public currentUser = signal<User | null>(null);
  public isAuthenticated = signal<boolean>(false);
  
  // BehaviorSubject for compatibility
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private authEpoch = 0;
  private sessionSettled = false;
  private markSessionReady: () => void = () => undefined;
  private readonly sessionReady: Promise<void>;

  // Lazy getters to avoid circular dependency
  private _permissionService?: PermissionService;
  private get permissionService(): PermissionService {
    if (!this._permissionService) {
      this._permissionService = this.injector.get(PermissionService);
    }
    return this._permissionService;
  }

  private _branchService?: BranchService;
  private get branchService(): BranchService {
    if (!this._branchService) {
      this._branchService = this.injector.get(BranchService);
    }
    return this._branchService;
  }

  private _userPreferenceService?: UserPreferenceService;
  private get userPreferenceService(): UserPreferenceService {
    if (!this._userPreferenceService) {
      this._userPreferenceService = this.injector.get(UserPreferenceService);
    }
    return this._userPreferenceService;
  }

  private _academicYearContext?: AcademicYearContextService;
  private get academicYearContext(): AcademicYearContextService {
    if (!this._academicYearContext) {
      this._academicYearContext = this.injector.get(AcademicYearContextService);
    }
    return this._academicYearContext;
  }

  private _themeService?: ThemeService;
  private get themeService(): ThemeService {
    if (!this._themeService) {
      this._themeService = this.injector.get(ThemeService);
    }
    return this._themeService;
  }

  constructor(
    private apiService: ApiService,
    private router: Router,
    private injector: Injector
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
    setTimeout(() => this.restoreSession(), 0);
  }

  /**
   * Resolves after the cookie session check finishes.
   * Route guards must wait so a hard reload (virtual login) is not treated as logged out.
   */
  whenReady(): Promise<void> {
    return this.sessionReady;
  }

  /**
   * Login user
   */
  login(credentials: LoginCredentials): Observable<LoginResponse> {
    return this.apiService.post<User>('/login', credentials).pipe(
      map(response => response as unknown as LoginResponse),
      tap(response => {
        if (response.success && response.access_token && response.user) {
          this.setSession(response);
          
          // Load user permissions and branches after successful login
          if (response.user && response.user.id) {
            const loginSlugs = response.user.permissions;
            if (Array.isArray(loginSlugs)) {
              this.permissionService.applyPermissionSlugs(loginSlugs);
            }
            if (response.user.enabled_features) {
              this.permissionService.applyEnabledFeatures(response.user.enabled_features);
            }
            if (response.user.enabled_permissions) {
              this.permissionService.applyEnabledPermissions(response.user.enabled_permissions);
            }
            this.permissionService.setOperatingBranch(
              response.user.role === 'SuperAdmin' ? 'all' : (response.user.branch_id ?? null)
            );
            this.permissionService.loadUserPermissions(response.user.id, undefined, true).subscribe();
            this.permissionService.loadModules().subscribe();
            this.branchService.getAccessibleBranches().subscribe();
            this.academicYearContext.bootstrapAfterLogin();
            this.userPreferenceService.loadPreferences({ force: true }).subscribe({
              next: () => {
                this.themeService.loadThemeFromPreferences();
              }
            });
          }
        }
      })
    );
  }

  /**
   * Register new user
   */
  register(data: RegisterData): Observable<LoginResponse> {
    return this.apiService.post<User>('/register', data).pipe(
      map(response => response as unknown as LoginResponse),
      tap(response => {
        if (response.success && response.access_token) {
          this.setSession(response);
        }
      })
    );
  }

  /**
   * Logout user
   */
  logout(): Observable<ApiResponse> {
    return this.apiService.post('/logout', {}).pipe(
      tap(() => this.clearSession()),
      catchError(() => {
        // Clear session even if API call fails
        this.clearSession();
        return of({ success: true, message: 'Logged out' });
      })
    );
  }

  /**
   * Get current user from API
   */
  getCurrentUser(): Observable<ApiResponse<User>> {
    return this.apiService.get<User>('/me').pipe(
      tap(response => {
        if (response.success && response.data) {
          this.updateCurrentUser(response.data);
          if (Array.isArray(response.data.permissions)) {
            this.permissionService.applyPermissionSlugs(response.data.permissions);
          }
          if (response.data.enabled_features) {
            this.permissionService.applyEnabledFeatures(response.data.enabled_features);
          }
          if (response.data.enabled_permissions) {
            this.permissionService.applyEnabledPermissions(response.data.enabled_permissions);
          }
          if (!this.permissionService.operatingBranchId()) {
            this.permissionService.setOperatingBranch(
              response.data.role === 'SuperAdmin' ? 'all' : (response.data.branch_id ?? null)
            );
          }
        }
      })
    );
  }

  /**
   * Forgot password
   */
  forgotPassword(email: string): Observable<ApiResponse> {
    return this.apiService.post('/forgot-password', { email });
  }

  /**
   * Reset password with token
   */
  resetPassword(data: { token: string, password: string, password_confirmation: string }): Observable<ApiResponse> {
    return this.apiService.post('/reset-password', data);
  }

  /**
   * Update user profile
   */
  updateProfile(data: Partial<User> | FormData): Observable<ApiResponse<User>> {
    const request = data instanceof FormData
      ? this.apiService.upload<User>('/profile', data)
      : this.apiService.put<User>('/profile', data);

    return request.pipe(
      tap(response => {
        const updated = (response.user || response.data) as User | undefined;
        if (response.success && updated) {
          this.updateCurrentUser(updated);
        }
      })
    );
  }

  /**
   * Change password
   */
  changePassword(currentPassword: string, password: string, password_confirmation: string): Observable<ApiResponse> {
    return this.apiService.put('/change-password', {
      current_password: currentPassword,
      password,
      password_confirmation
    });
  }

  /**
   * Set authentication session
   */
  private setSession(response: LoginResponse): void {
    this.authEpoch++;
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);

    if (response.user) {
      this.updateCurrentUser(response.user);
    }

    this.isAuthenticated.set(true);
    this.markSessionReady();
  }

  /**
   * Clear authentication session
   */
  clearSession(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUser.set(null);
    this.currentUserSubject.next(null);
    this.isAuthenticated.set(false);
    
    // Clear permissions and branches
    this.permissionService.clearPermissions();
    this.branchService.clearCache();
    this.userPreferenceService.clearCache();
    this.academicYearContext.clearCache();

    const path = window.location.pathname;
    const onGuestAuth = path.startsWith('/auth/login')
      || path.startsWith('/auth/forgot-password')
      || path.startsWith('/auth/reset-password');
    if (!path.startsWith('/company-portal') && !onGuestAuth) {
      this.router.navigate(['/auth/login']);
    }
  }

  /**
   * Load user from local storage
   */
  private restoreSession(): void {
    if (window.location.pathname.startsWith('/company-portal')) {
      this.markSessionReady();
      return;
    }
    const epoch = this.authEpoch;
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.getCurrentUser().subscribe({
      next: (response) => {
        if (epoch !== this.authEpoch) {
          this.markSessionReady();
          return;
        }
        if (response.success && response.data) {
          this.isAuthenticated.set(true);
          const user = response.data;
          if (user.id) {
            this.permissionService.loadUserPermissions(user.id, undefined, true).subscribe();
            this.permissionService.loadModules().subscribe();
            this.branchService.getAccessibleBranches().subscribe();
          }
        }
        this.markSessionReady();
      },
      error: () => {
        if (epoch !== this.authEpoch) {
          this.markSessionReady();
          return;
        }
        this.currentUser.set(null);
        this.currentUserSubject.next(null);
        this.isAuthenticated.set(false);
        this.markSessionReady();
      }
    });
  }

  /**
   * Update current user
   */
  private updateCurrentUser(user: User): void {
    this.currentUser.set(user);
    this.currentUserSubject.next(user);
  }

  /**
   * Get authentication token
   */
  getToken(): string | null {
    return null;
  }

  /**
   * Get student by user ID (for logged-in students)
   */
  getStudentByUserId(userId: number): Observable<any> {
    return this.apiService.get(`/students/by-user/${userId}`);
  }

  /**
   * Check if user is authenticated
   */
  isLoggedIn(): boolean {
    return this.isAuthenticated();
  }

  /**
   * Check user role
   */
  hasRole(role: string | string[]): boolean {
    const user = this.currentUser();
    if (!user) return false;
    
    const roles = Array.isArray(role) ? role : [role];
    return roles.includes(user.role);
  }

  /**
   * Check if user is admin
   */
  isAdmin(): boolean {
    return this.hasRole(['SuperAdmin', 'BranchAdmin']);
  }

  /**
   * Check if user is driver
   */
  isDriver(): boolean {
    return this.hasRole('Driver');
  }

  /**
   * Get user full name
   */
  getUserFullName(): string {
    const user = this.currentUser();
    return user ? `${user.first_name} ${user.last_name}` : '';
  }
}

