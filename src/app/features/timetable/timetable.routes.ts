import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const TIMETABLE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/timetable-list/timetable-list.component').then(m => m.TimetableListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['timetable.view', 'timetable.manage'], permissionMode: 'any' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/timetable-form/timetable-form.component').then(m => m.TimetableFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['timetable.create', 'timetable.manage'], permissionMode: 'any' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/timetable-form/timetable-form.component').then(m => m.TimetableFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['timetable.edit', 'timetable.manage'], permissionMode: 'any' }
  },
  {
    path: 'class/:grade/:section',
    loadComponent: () => import('./pages/timetable-view/timetable-view.component').then(m => m.TimetableViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['timetable.view', 'timetable.manage'], permissionMode: 'any' }
  }
];
