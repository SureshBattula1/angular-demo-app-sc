import { inject } from '@angular/core';
import { CanActivateFn, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { PermissionService } from '../services/permission.service';
import { AuthService } from '../services/auth.service';

export const permissionGuard: CanActivateFn = (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const permissionService = inject(PermissionService);
  const authService = inject(AuthService);
  const router = inject(Router);

  const requiredPermissions = route.data['permissions'] as string | string[];
  const mode = route.data['permissionMode'] as 'any' | 'all' || 'any';

  const user = authService.currentUser();
  const storedRole = user?.role || readStoredUserRole();
  const allowedRoles = route.data['roles'] as string[] | undefined;
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && storedRole && !allowedRoles.includes(storedRole)) {
    router.navigate(['/dashboard'], {
      queryParams: { error: 'permission_denied' }
    });
    return false;
  }

  const isStudentRole = user?.role === 'Student' || storedRole === 'Student';
  if (isStudentRole) {
    return evaluateStudentOwnRecord(state, router);
  }

  const evaluate = () => evaluatePermission(route, state, requiredPermissions, mode, permissionService, authService, router, storedRole);

  if (user?.id && authService.isLoggedIn()) {
    return permissionService.refreshPermissions(user.id).pipe(
      map(() => evaluate()),
      catchError(() => of(evaluate()))
    );
  }

  return evaluate();
};

function evaluateStudentOwnRecord(state: RouterStateSnapshot, router: Router): boolean {
  const path = (state.url.split('?')[0] || '').replace(/\/+$/, '') || '/';

  if (studentMayOpen(path)) {
    return true;
  }

  router.navigate(['/dashboard'], {
    queryParams: { error: 'permission_denied' }
  });
  return false;
}

function studentMayOpen(path: string): boolean {
  if (
    path === '/dashboard' ||
    path.startsWith('/dashboard/') ||
    path === '/holidays' ||
    path.startsWith('/holidays/') ||
    path === '/notifications' ||
    path.startsWith('/notifications/') ||
    path === '/profile' ||
    path.startsWith('/profile/')
  ) {
    return true;
  }

  if (path === '/assignments' || path.startsWith('/assignments/')) {
    return !path.includes('/create') && !path.includes('/edit');
  }

  if (path === '/timetable' || path.startsWith('/timetable/')) {
    return !path.includes('/create') && !path.includes('/edit');
  }

  if (path === '/attendance') {
    return true;
  }

  if (path === '/fees') {
    return true;
  }

  if (path.startsWith('/fees/student/')) {
    const requestedId = path.slice('/fees/student/'.length);
    const ownId = readStoredUserId();
    return !!ownId && requestedId === ownId;
  }

  if (path === '/exams') {
    return true;
  }

  if (path === '/leaves') {
    return true;
  }

  if (path === '/library' || path === '/library/my') {
    return true;
  }

  if (path === '/transport' || path === '/transport/my') {
    return true;
  }

  if (path === '/id-cards') {
    return true;
  }

  if (path === '/students' || path.startsWith('/students/view/')) {
    return true;
  }

  return false;
}

function evaluatePermission(
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
  requiredPermissions: string | string[] | undefined,
  mode: 'any' | 'all',
  permissionService: PermissionService,
  authService: AuthService,
  router: Router,
  storedRole: string | null
): boolean {
  const user = authService.currentUser();
  const isDriverRole = user?.role === 'Driver' || storedRole === 'Driver';
  if (isDriverRole && state.url.startsWith('/transport')) {
    if (
      state.url.includes('/transport/boarding') ||
      state.url.includes('/transport/driver-portal') ||
      state.url === '/transport' ||
      state.url === '/transport/'
    ) {
      return true;
    }
    router.navigate(['/transport/boarding']);
    return false;
  }
  if (state.url.includes('/transport/driver-portal')) {
    if (isDriverRole || permissionService.hasPermission('transport.view')) {
      return true;
    }
    router.navigate(['/dashboard']);
    return false;
  }

  if (!requiredPermissions) {
    return true;
  }

  const permissions = Array.isArray(requiredPermissions)
    ? requiredPermissions
    : [requiredPermissions];

  const userPermissions = permissionService.userPermissions();
  const hasToken = authService.isLoggedIn();

  if (hasToken && (!user || userPermissions.length === 0)) {
    return true;
  }

  const moduleEnabled = (permission: string) =>
    permissionService.isPermissionAllowed(permission) &&
    permissionService.isModuleEnabled(permissionService.moduleSlugFromPermission(permission));

  const modulesOk = mode === 'all'
    ? permissions.every(moduleEnabled)
    : permissions.some(moduleEnabled);
  if (!modulesOk) {
    if (route.url[0]?.path !== 'dashboard') {
      router.navigate(['/dashboard'], {
        queryParams: {
          error: 'permission_denied',
          required: permissions.join(',')
        }
      });
    }
    return false;
  }

  if (
    storedRole === 'SuperAdmin' &&
    permissions.some(
      p =>
        (p === 'dashboard.view' ||
        p.startsWith('assignments.') ||
        p.startsWith('timetable.') ||
        p.startsWith('notifications.')) &&
        moduleEnabled(p)
    )
  ) {
    return true;
  }

  const assignmentRoles = ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Student', 'Staff'];
  if (
    storedRole &&
    assignmentRoles.includes(storedRole) &&
    permissions.some(p => p.startsWith('assignments.') && moduleEnabled(p))
  ) {
    return true;
  }

  const timetableViewRoles = ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Student', 'Staff'];
  const timetableManageRoles = ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Staff'];
  if (storedRole && permissions.some(p => p.startsWith('timetable.') && moduleEnabled(p))) {
    const allowsView = permissions.includes('timetable.view') && timetableViewRoles.includes(storedRole);
    const allowsWrite =
      permissions.some(p => p === 'timetable.create' || p === 'timetable.edit' || p === 'timetable.manage') &&
      timetableManageRoles.includes(storedRole);
    if (allowsView || allowsWrite) {
      return true;
    }
  }

  const hasPermission = mode === 'all'
    ? permissionService.hasAllPermissions(permissions)
    : permissionService.hasAnyPermission(permissions);

  if (!hasPermission) {
    if (isDriverRole) {
      router.navigate(['/transport/boarding']);
      return false;
    }
    if (route.url[0]?.path !== 'dashboard') {
      router.navigate(['/dashboard'], {
        queryParams: {
          error: 'permission_denied',
          required: permissions.join(',')
        }
      });
    }
    return false;
  }

  return true;
}

function readStoredUserRole(): string | null {
  const raw = localStorage.getItem('current_user');
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw)?.role ?? null;
  } catch {
    return null;
  }
}

function readStoredUserId(): string | null {
  const raw = localStorage.getItem('current_user');
  if (!raw) {
    return null;
  }
  try {
    const id = JSON.parse(raw)?.id;
    return id === undefined || id === null ? null : String(id);
  } catch {
    return null;
  }
}
