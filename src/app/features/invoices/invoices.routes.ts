import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

// Invoice module is unused in the current school app. Fees and Accounts cover finance.
// These routes stay in the codebase, but the school app redirects /invoices to the dashboard.
export const INVOICES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/invoice-list/invoice-list.component')
      .then(m => m.InvoiceListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'invoices.view' }
  },
  {
    path: 'generate',
    loadComponent: () => import('./pages/invoice-generator/invoice-generator.component')
      .then(m => m.InvoiceGeneratorComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'invoices.create' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/invoice-form/invoice-form.component')
      .then(m => m.InvoiceFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'invoices.create' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/invoice-form/invoice-form.component')
      .then(m => m.InvoiceFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'invoices.edit' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/invoice-view/invoice-view.component')
      .then(m => m.InvoiceViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'invoices.view' }
  }
];
