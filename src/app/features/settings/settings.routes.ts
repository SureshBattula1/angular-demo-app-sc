import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';
import { settingsIndexGuard } from '../../core/guards/settings-index.guard';
import { AcademicYearListComponent } from './pages/academic-years/academic-year-list/academic-year-list.component';
import { AcademicYearFormComponent } from './pages/academic-years/academic-year-form/academic-year-form.component';
import { AcademicYearViewComponent } from './pages/academic-years/academic-year-view/academic-year-view.component';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./layouts/settings-shell/settings-shell.component').then(m => m.SettingsShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [settingsIndexGuard],
        children: []
      },
      // Roles routes
      {
        path: 'roles',
        loadComponent: () => import('./pages/roles/role-list/role-list.component').then(m => m.RoleListComponent),
        canActivate: [permissionGuard],
        data: { permissions: ['roles.view', 'roles.create', 'roles.edit', 'roles.update'], permissionMode: 'any' }
      },
      {
        path: 'roles/create',
        loadComponent: () => import('./pages/roles/role-form/role-form.component').then(m => m.RoleFormComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'roles.create' }
      },
      {
        path: 'roles/edit/:id',
        loadComponent: () => import('./pages/roles/role-form/role-form.component').then(m => m.RoleFormComponent),
        canActivate: [permissionGuard],
        data: { permissions: ['roles.edit', 'roles.update'], permissionMode: 'any' }
      },
      {
        path: 'roles/view/:id',
        loadComponent: () => import('./pages/roles/role-view/role-view.component').then(m => m.RoleViewComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'roles.view' }
      },
      // Permissions routes
      {
        path: 'permissions',
        loadComponent: () => import('./pages/permissions/permission-list/permission-list.component').then(m => m.PermissionListComponent),
        canActivate: [permissionGuard],
        data: { permissions: ['permissions.view', 'permissions.create'], permissionMode: 'any' }
      },
      // Users routes
      {
        path: 'users',
        loadComponent: () => import('./pages/users/user-list/user-list.component').then(m => m.UserListComponent),
        canActivate: [permissionGuard],
        data: { permissions: ['users.view', 'users.create'], permissionMode: 'any' }
      },
      {
        path: 'users/create',
        loadComponent: () => import('./pages/users/user-form/user-form.component').then(m => m.UserFormComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'users.create' }
      },
      {
        path: 'users/edit/:id',
        loadComponent: () => import('./pages/users/user-form/user-form.component').then(m => m.UserFormComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'users.update' }
      },
      {
        path: 'users/view/:id',
        loadComponent: () => import('./pages/users/user-view/user-view.component').then(m => m.UserViewComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'users.view' }
      },
      {
        path: 'users/:id/permissions',
        loadComponent: () => import('./pages/users/user-permissions/user-permissions.component').then(m => m.UserPermissionsComponent),
        canActivate: [permissionGuard],
        data: { permissions: 'users.manage_roles' }
      },
      // Academic Years routes
      {
        path: 'academic-years',
        component: AcademicYearListComponent,
        canActivate: [permissionGuard],
        data: { permissions: ['settings.view', 'settings.edit'], permissionMode: 'any' }
      },
      {
        path: 'academic-years/create',
        component: AcademicYearFormComponent,
        canActivate: [permissionGuard],
        data: { permissions: 'settings.edit' }
      },
      {
        path: 'academic-years/edit/:id',
        component: AcademicYearFormComponent,
        canActivate: [permissionGuard],
        data: { permissions: 'settings.edit' }
      },
      {
        path: 'academic-years/view/:id',
        component: AcademicYearViewComponent,
        canActivate: [permissionGuard],
        data: { permissions: ['settings.view', 'settings.edit'], permissionMode: 'any' }
      },
      {
        path: 'promotions',
        loadChildren: () => import('../promotions/promotions.routes').then(m => m.PROMOTIONS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['promotions.view', 'promotions.promote', 'students.promote'], permissionMode: 'any' }
      },
      {
        path: 'imports',
        loadChildren: () => import('../imports/imports.routes').then(m => m.IMPORTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'import.view' }
      },
      // Enterprise Audit Logs route
      {
        path: 'audit-logs',
        loadComponent: () =>
          import('./pages/audit-logs/audit-log-list/audit-log-list.component').then(
            m => m.AuditLogListComponent
          ),
        canActivate: [permissionGuard],
        data: {
          permissions: ['audit_logs.view', 'settings.view'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin']
        }
      }
    ]
  }
];

