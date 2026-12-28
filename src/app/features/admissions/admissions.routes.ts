import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const ADMISSIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/admission-list/admission-list.component').then(m => m.AdmissionListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'admissions.view' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/admission-form/admission-form.component').then(m => m.AdmissionFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'admissions.create' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/admission-view/admission-view.component').then(m => m.AdmissionViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'admissions.view' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/admission-form/admission-form.component').then(m => m.AdmissionFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'admissions.edit' }
  }
];
