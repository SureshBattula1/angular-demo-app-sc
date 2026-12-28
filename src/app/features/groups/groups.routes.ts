import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const GROUPS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/group-list/group-list.component').then(m => m.GroupListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'groups.view' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/group-form/group-form.component').then(m => m.GroupFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'groups.create' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/group-form/group-form.component').then(m => m.GroupFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'groups.edit' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/group-view/group-view.component').then(m => m.GroupViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'groups.view' }
  },
  {
    path: ':id/members',
    loadComponent: () => import('./pages/manage-members').then(m => m.ManageMembersComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'groups.edit' }
  }
];
