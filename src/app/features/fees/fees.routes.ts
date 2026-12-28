import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const FEES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/fee-entry/fee-entry.component').then(m => m.FeeEntryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['fees.view', 'fees.collect', 'fees.report'], permissionMode: 'any' }
  },
  {
    path: 'reports',
    loadComponent: () => import('./pages/fee-entry/fee-entry.component').then(m => m.FeeEntryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.report' }
  },
  {
    path: 'structure/create',
    loadComponent: () => import('./pages/fee-structure-form/fee-structure-form.component').then(m => m.FeeStructureFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.create' }
  },
  {
    path: 'structure/edit/:id',
    loadComponent: () => import('./pages/fee-structure-form/fee-structure-form.component').then(m => m.FeeStructureFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.edit' }
  },
  {
    path: 'structure/view/:id',
    loadComponent: () => import('./pages/fee-structure-view/fee-structure-view.component').then(m => m.FeeStructureViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.view' }
  },
  {
    path: 'payment/create',
    loadComponent: () => import('./pages/fee-payment-form/fee-payment-form.component').then(m => m.FeePaymentFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.collect' }
  },
  {
    path: 'payment/view/:id',
    loadComponent: () => import('./pages/fee-payment-view/fee-payment-view.component').then(m => m.FeePaymentViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.view' }
  },
  {
    path: 'student/:id',
    loadComponent: () => import('./pages/fee-view/fee-view.component').then(m => m.FeeViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.view' }
  },
  {
    path: 'type/create',
    loadComponent: () => import('./pages/fee-type-form/fee-type-form.component').then(m => m.FeeTypeFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.create' }
  },
  {
    path: 'type/edit/:id',
    loadComponent: () => import('./pages/fee-type-form/fee-type-form.component').then(m => m.FeeTypeFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.edit' }
  },
  {
    path: 'type/view/:id',
    loadComponent: () => import('./pages/fee-type-view/fee-type-view.component').then(m => m.FeeTypeViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'fees.view' }
  }
];
