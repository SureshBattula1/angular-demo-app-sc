import { Injectable, signal } from '@angular/core';
import { Observable, BehaviorSubject, of, tap, shareReplay, finalize } from 'rxjs';
import { ApiService, ApiResponse } from './api.service';
import { isUnusedSchoolModule } from '../config/unused-school-modules';

export interface Permission {
  id: number;
  module_id: number;
  name: string;
  slug: string;
  action: string;
  module?: Module;
}

export interface Module {
  id: number;
  name: string;
  slug: string;
  icon: string;
  route: string;
  order: number;
  permissions?: Permission[];
}

export interface Role {
  id: number;
  name: string;
  slug: string;
  level: number;
  permissions?: Permission[];
}

@Injectable({
  providedIn: 'root'
})
export class PermissionService {
  private readonly PERMISSIONS_KEY = 'user_permissions';
  private readonly MODULES_KEY = 'user_modules';
  private readonly FEATURES_KEY = 'user_enabled_features';
  private readonly PERMISSION_FLAGS_KEY = 'user_enabled_permissions';
  private readonly OPERATING_BRANCH_KEY = 'operating_branch_id';

  // Signals for reactive state management
  public userPermissions = signal<string[]>([]);
  public availableModules = signal<Module[]>([]);
  public enabledFeatures = signal<Record<string, boolean>>({});
  public enabledPermissions = signal<Record<string, boolean>>({});
  public operatingBranchId = signal<number | string | 'all' | null>(null);
  
  // BehaviorSubject for backward compatibility
  private permissionsInflight = new Map<string, Observable<ApiResponse>>();
  private lastPermissionsResponse: ApiResponse | null = null;
  private permissionsLoadedAt = 0;
  private permissionsLoadedKey = '';
  private readonly permissionsTtlMs = 30000;
  private permissionsSubject = new BehaviorSubject<string[]>([]);
  public permissions$ = this.permissionsSubject.asObservable();

  constructor(private apiService: ApiService) {
    this.loadPermissionsFromStorage();
  }

  /**
   * Load user permissions from API
   */
  loadUserPermissions(userId: string | number, branchId?: number | string | 'all' | null, force = false): Observable<ApiResponse> {
    const operatingBranch = branchId ?? this.operatingBranchId();
    const params = operatingBranch && operatingBranch !== 'all'
      ? { branch_id: operatingBranch }
      : operatingBranch === 'all'
        ? { branch_id: 'all' }
        : undefined;

    const inflightKey = `${userId}:${operatingBranch ?? ''}`;
    const existing = this.permissionsInflight.get(inflightKey);
    if (existing) {
      return existing;
    }

    if (!force && this.hasFreshPermissions(inflightKey) && this.lastPermissionsResponse) {
      return of(this.lastPermissionsResponse);
    }

    const request = this.apiService.get(`/permissions/user/${userId}/permissions`, params).pipe(
      tap({
        next: (response) => {
          if (response.success && response.data) {
            const data = response.data as any;
            const permissions = data.permission_slugs || 
                              this.extractPermissionSlugs(data.permissions);
            
            if (Array.isArray(permissions)) {
              this.applyPermissionSlugs(permissions);
            }
            if (data.enabled_features && typeof data.enabled_features === 'object') {
              this.applyEnabledFeatures(data.enabled_features);
            }
            if (data.enabled_permissions && typeof data.enabled_permissions === 'object') {
              this.applyEnabledPermissions(data.enabled_permissions);
            }
            this.lastPermissionsResponse = response;
            this.permissionsLoadedAt = Date.now();
            this.permissionsLoadedKey = inflightKey;
          }
        },
        error: () => {
          // Keep cached slugs so the sidebar does not go blank on a failed refresh.
        }
      }),
      finalize(() => this.permissionsInflight.delete(inflightKey)),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    this.permissionsInflight.set(inflightKey, request);
    return request;
  }

  /**
   * Load available modules
   */
  loadModules(): Observable<ApiResponse<Module[]>> {
    return this.apiService.get<Module[]>('/permissions/modules').pipe(
      tap(response => {
        if (response.success && response.data) {
          this.setModules(response.data);
        }
      })
    );
  }

  /**
   * Check if user has a specific permission
   * NO CACHING - Checks against loaded permissions from API
   */
  hasPermission(permission: string): boolean {
    if (!this.isPermissionAllowed(permission)) {
      return false;
    }
    if (!this.isModuleEnabled(this.moduleSlugFromPermission(permission))) {
      return false;
    }
    if (this.isSuperAdmin()) {
      return true;
    }
    const permissions = this.userPermissions();
    return permissions.includes(permission);
  }

  isPermissionAllowed(permission: string): boolean {
    if (!permission) {
      return true;
    }
    const moduleSlug = this.moduleSlugFromPermission(permission);
    if (moduleSlug === 'dashboard' || moduleSlug === 'profile') {
      return true;
    }
    const flags = this.enabledPermissions();
    if (!flags || Object.keys(flags).length === 0) {
      return true;
    }
    return flags[permission] !== false;
  }

  isModuleEnabled(moduleSlug: string): boolean {
    if (!moduleSlug || moduleSlug === 'dashboard' || moduleSlug === 'profile') {
      return true;
    }
    const features = this.enabledFeatures();
    if (!features || Object.keys(features).length === 0) {
      return true;
    }
    return features[moduleSlug] !== false;
  }

  moduleSlugFromPermission(permission: string): string {
    const dot = permission.indexOf('.');
    return dot === -1 ? permission : permission.slice(0, dot);
  }

  setOperatingBranch(branchId: number | string | 'all' | null): void {
    this.operatingBranchId.set(branchId);
    if (branchId === null) {
      localStorage.removeItem(this.OPERATING_BRANCH_KEY);
    } else {
      localStorage.setItem(this.OPERATING_BRANCH_KEY, String(branchId));
    }
  }

  applyEnabledFeatures(features: Record<string, boolean>): void {
    this.enabledFeatures.set(features || {});
    localStorage.setItem(this.FEATURES_KEY, JSON.stringify(features || {}));
  }

  applyEnabledPermissions(permissions: Record<string, boolean>): void {
    this.enabledPermissions.set(permissions || {});
    localStorage.setItem(this.PERMISSION_FLAGS_KEY, JSON.stringify(permissions || {}));
  }

  /**
   * Check if user has any of the given permissions
   */
  hasAnyPermission(permissions: string[]): boolean {
    if (!permissions || permissions.length === 0) return true;
    return permissions.some(p => this.hasPermission(p));
  }

  /**
   * Check if user has all given permissions
   */
  hasAllPermissions(permissions: string[]): boolean {
    if (!permissions || permissions.length === 0) return true;
    return permissions.every(p => this.hasPermission(p));
  }

  /**
   * Check if current user is super admin
   */
  private isSuperAdmin(): boolean {
    const userStr = localStorage.getItem('current_user');
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        return user.role === 'SuperAdmin';
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * Get accessible modules for current user
   */
  getAccessibleModules(): Module[] {
    const modules = this.availableModules();

    return modules.filter(module => {
      if (!this.isModuleEnabled(module.slug)) {
        return false;
      }
      if (this.isSuperAdmin()) {
        return true;
      }
      const modulePermissions = module.permissions || [];
      return modulePermissions.some(perm => this.hasPermission(perm.slug));
    });
  }

  /**
   * Get permissions for a specific module
   */
  getModulePermissions(moduleSlug: string): string[] {
    const permissions = this.userPermissions();
    return permissions.filter(p => p.startsWith(`${moduleSlug}.`));
  }

  /**
   * Check if user can perform action on module
   */
  canPerformAction(moduleSlug: string, action: string): boolean {
    return this.hasPermission(`${moduleSlug}.${action}`);
  }

  /**
   * Apply permission slugs from login or the permissions API.
   */
  applyPermissionSlugs(permissions: string[]): void {
    this.setPermissions(permissions);
  }

  /**
   * Set user permissions
   * Stores in memory (Signal) and localStorage for persistence
   */
  private setPermissions(permissions: string[]): void {
    this.userPermissions.set(permissions);
    this.permissionsSubject.next(permissions);
    localStorage.setItem(this.PERMISSIONS_KEY, JSON.stringify(permissions));
  }

  /**
   * Set available modules
   */
  private setModules(modules: Module[]): void {
    // Invoice module is unused in the current school app. Fees and Accounts cover finance.
    const visibleModules = modules.filter(module => !isUnusedSchoolModule(module.slug));
    this.availableModules.set(visibleModules);
    localStorage.setItem(this.MODULES_KEY, JSON.stringify(visibleModules));
  }

  /**
   * Clear permissions (on logout)
   */
  clearPermissions(): void {
    this.userPermissions.set([]);
    this.availableModules.set([]);
    this.enabledFeatures.set({});
    this.enabledPermissions.set({});
    this.operatingBranchId.set(null);
    this.permissionsSubject.next([]);
    this.permissionsInflight.clear();
    this.lastPermissionsResponse = null;
    this.permissionsLoadedAt = 0;
    this.permissionsLoadedKey = '';
    localStorage.removeItem(this.PERMISSIONS_KEY);
    localStorage.removeItem(this.MODULES_KEY);
    localStorage.removeItem(this.FEATURES_KEY);
    localStorage.removeItem(this.PERMISSION_FLAGS_KEY);
    localStorage.removeItem(this.OPERATING_BRANCH_KEY);
  }

  /**
   * Load permissions from localStorage
   */
  private loadPermissionsFromStorage(): void {
    const permStr = localStorage.getItem(this.PERMISSIONS_KEY);
    const modulesStr = localStorage.getItem(this.MODULES_KEY);
    const featuresStr = localStorage.getItem(this.FEATURES_KEY);
    const permissionFlagsStr = localStorage.getItem(this.PERMISSION_FLAGS_KEY);
    const operatingBranch = localStorage.getItem(this.OPERATING_BRANCH_KEY);

    if (operatingBranch === 'all') {
      this.operatingBranchId.set('all');
    } else if (operatingBranch) {
      this.operatingBranchId.set(operatingBranch);
    }

    if (featuresStr) {
      try {
        this.enabledFeatures.set(JSON.parse(featuresStr) || {});
      } catch {
        localStorage.removeItem(this.FEATURES_KEY);
      }
    }

    if (permissionFlagsStr) {
      try {
        this.enabledPermissions.set(JSON.parse(permissionFlagsStr) || {});
      } catch {
        localStorage.removeItem(this.PERMISSION_FLAGS_KEY);
      }
    }
    
    if (permStr) {
      try {
        const permissions = JSON.parse(permStr);
        this.userPermissions.set(permissions);
        this.permissionsSubject.next(permissions);
      } catch {
        // Invalid JSON, clear it
        localStorage.removeItem(this.PERMISSIONS_KEY);
      }
    }
    
    if (modulesStr) {
      try {
        const storedModules = JSON.parse(modulesStr) as Module[];
        // Invoice module is unused in the current school app. Fees and Accounts cover finance.
        this.availableModules.set(storedModules.filter(module => !isUnusedSchoolModule(module.slug)));
      } catch {
        // Invalid JSON, clear it
        localStorage.removeItem(this.MODULES_KEY);
      }
    }
  }

  /**
   * Extract permission slugs from API response
   */
  private extractPermissionSlugs(permissionsData: any): string[] {
    const slugs: string[] = [];
    
    if (Array.isArray(permissionsData)) {
      permissionsData.forEach(perm => {
        if (perm.slug) slugs.push(perm.slug);
      });
    } else if (typeof permissionsData === 'object') {
      // Grouped by module
      Object.values(permissionsData).forEach((perms: any) => {
        if (Array.isArray(perms)) {
          perms.forEach(perm => {
            if (perm.slug) slugs.push(perm.slug);
          });
        }
      });
    }
    
    return slugs;
  }

  /**
   * Refresh permissions from server
   */
  refreshPermissions(userId: string | number): Observable<ApiResponse> {
    return this.loadUserPermissions(userId);
  }

  private hasFreshPermissions(cacheKey: string): boolean {
    return this.permissionsLoadedKey === cacheKey
      && this.permissionsLoadedAt > 0
      && (Date.now() - this.permissionsLoadedAt) < this.permissionsTtlMs
      && this.userPermissions().length > 0;
  }

  /**
   * Reload campus flags after the user picks a campus so action buttons follow that campus.
   * All Branches keeps the union of enabled flags.
   */
  applyCampusSelection(userId: string | number, branchId: number | string | 'all' | null): Observable<ApiResponse> {
    const operating = branchId && branchId !== 'all' ? branchId : 'all';
    this.setOperatingBranch(operating);
    return this.loadUserPermissions(userId, operating, true);
  }
}

