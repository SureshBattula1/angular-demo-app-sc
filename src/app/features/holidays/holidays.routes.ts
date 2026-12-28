import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const HOLIDAYS_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'calendar',
    pathMatch: 'full'
  },
  {
    path: 'calendar',
    loadComponent: () => import('./pages/holiday-calendar/holiday-calendar.component')
      .then(m => m.HolidayCalendarComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'holidays.view' }
  },
  {
    path: 'list',
    loadComponent: () => import('./pages/holiday-list/holiday-list.component')
      .then(m => m.HolidayListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'holidays.view' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/holiday-form/holiday-form.component')
      .then(m => m.HolidayFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'holidays.create' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/holiday-form/holiday-form.component')
      .then(m => m.HolidayFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'holidays.edit' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/holiday-view/holiday-view.component')
      .then(m => m.HolidayViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'holidays.view' }
  }
];
