import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const BRANCH_TRANSFERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/transfer-list/transfer-list.component').then(m => m.TransferListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'branches.view' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/transfer-form/transfer-form.component').then(m => m.TransferFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'branches.edit' }
  },
  {
    path: 'statistics',
    loadComponent: () => import('./pages/transfer-statistics/transfer-statistics.component').then(m => m.TransferStatisticsComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'branches.view' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/transfer-view/transfer-view.component').then(m => m.TransferViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'branches.view' }
  }
];
