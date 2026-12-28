import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/attendance-entry/attendance-entry.component').then(m => m.AttendanceEntryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['student_attendance.view', 'teacher_attendance.view'], permissionMode: 'any' }
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/attendance-dashboard/attendance-dashboard.component').then(m => m.AttendanceDashboardComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['student_attendance.view', 'teacher_attendance.view'], permissionMode: 'any' }
  },
  {
    path: 'mark',
    loadComponent: () => import('./pages/attendance-form/attendance-form.component').then(m => m.AttendanceFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['student_attendance.mark', 'teacher_attendance.mark'], permissionMode: 'any' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/attendance-edit/attendance-edit.component').then(m => m.AttendanceEditComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['student_attendance.edit', 'teacher_attendance.edit'], permissionMode: 'any' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/attendance-view/attendance-view.component').then(m => m.AttendanceViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['student_attendance.view', 'teacher_attendance.view'], permissionMode: 'any' }
  }
];
