import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { AuthService } from '../services/auth.service';

/**
 * Dynamically resolves the best default child route when navigating to `/settings`.
 * Priority:
 * 1. Roles (if user has roles permissions)
 * 2. Permissions (if user has permissions permissions)
 * 3. Users (if user has users permissions)
 * 4. Academic Years (general settings fallback)
 */
export const settingsIndexGuard: CanActivateFn = (): UrlTree => {
  const permissionService = inject(PermissionService);
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.currentUser();
  const isSuperAdmin = user?.role === 'SuperAdmin';
  const canEnter = isSuperAdmin || permissionService.hasAnyPermission([
    'settings.view',
    'roles.view',
    'permissions.view',
    'users.view',
    'promotions.view',
    'import.view'
  ]);
  if (!canEnter) {
    return router.parseUrl('/dashboard');
  }

  if (isSuperAdmin || permissionService.hasAnyPermission(['roles.view', 'roles.create', 'roles.edit', 'roles.update'])) {
    return router.parseUrl('/settings/roles');
  }

  if (permissionService.hasAnyPermission(['permissions.view', 'permissions.create'])) {
    return router.parseUrl('/settings/permissions');
  }

  if (permissionService.hasAnyPermission(['users.view', 'users.create', 'users.update'])) {
    return router.parseUrl('/settings/users');
  }

  // Fallback for BranchAdmin or any user with settings access
  return router.parseUrl('/settings/academic-years');
};
