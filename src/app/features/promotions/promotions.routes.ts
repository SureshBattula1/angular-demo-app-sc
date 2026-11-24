import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const PROMOTIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/promotion-dashboard/promotion-dashboard.component').then(m => m.PromotionDashboardComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['promotions.view', 'promotions.promote', 'students.promote'], permissionMode: 'any' }
  },
  {
    path: 'promote',
    loadComponent: () => import('./pages/student-promotion-wizard/student-promotion-wizard.component').then(m => m.StudentPromotionWizardComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['promotions.promote', 'students.promote'], permissionMode: 'any' }
  },
  {
    path: 'history',
    loadComponent: () => import('./pages/promotion-history/promotion-history.component').then(m => m.PromotionHistoryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['promotions.view', 'promotions.promote', 'students.promote'], permissionMode: 'any' }
  },
  {
    path: 'view/:batchId',
    loadComponent: () => import('./pages/promotion-view/promotion-view.component').then(m => m.PromotionViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['promotions.view', 'promotions.promote', 'students.promote'], permissionMode: 'any' }
  }
];
