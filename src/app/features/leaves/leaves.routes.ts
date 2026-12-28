import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const leavesRoutes: Routes = [
  {
    path: '',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'leaves.view' },
    loadComponent: () =>
      import('./pages/leave-entry/leave-entry.component').then(m => m.LeaveEntryComponent)
  },
  {
    path: 'add',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'leaves.create' },
    loadComponent: () =>
      import('./pages/leave-form/leave-form.component').then(m => m.LeaveFormComponent)
  },
  {
    path: 'edit/:id',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'leaves.edit' },
    loadComponent: () =>
      import('./pages/leave-form/leave-form.component').then(m => m.LeaveFormComponent)
  },
  {
    path: 'view/:id',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'leaves.view' },
    loadComponent: () =>
      import('./pages/leave-view/leave-view.component').then(m => m.LeaveViewComponent)
  }
];
