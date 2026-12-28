import { Routes } from '@angular/router';

export const PERMISSIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./permission-list/permission-list.component').then(m => m.PermissionListComponent)
  },
  {
    path: ':schoolId/:branchId',
    loadComponent: () => import('./permission-view/permission-view.component').then(m => m.PermissionViewComponent)
  },
  {
    path: ':schoolId/:branchId/edit',
    loadComponent: () => import('./permission-edit/permission-edit.component').then(m => m.PermissionEditComponent)
  }
];
