import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const IMPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/import-dashboard/import-dashboard.component').then(m => m.ImportDashboardComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'import.view' }
  },
  {
    path: 'students',
    loadComponent: () => import('./pages/student-import/student-import.component').then(m => m.StudentImportComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'import.upload' }
  },
  {
    path: 'teachers',
    loadComponent: () => import('./pages/teacher-import/teacher-import.component').then(m => m.TeacherImportComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'import.upload' }
  },
  {
    path: 'history',
    loadComponent: () => import('./pages/import-history/import-history.component').then(m => m.ImportHistoryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'import.view' }
  },
  {
    path: 'view/:batchId',
    loadComponent: () => import('./pages/import-view/import-view.component').then(m => m.ImportViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'import.view' }
  }
];
