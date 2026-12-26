import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

export const COMMUNICATIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/notification-center/notification-center.component').then(
        (m) => m.NotificationCenterComponent
      )
  },
  {
    path: 'notifications/compose',
    loadComponent: () =>
      import('./pages/compose-notification/compose-notification.component').then(
        (m) => m.ComposeNotificationComponent
      ),
    canActivate: [permissionGuard],
    data: { permissions: ['notifications.create', 'notifications.view'], permissionMode: 'any' }
  }
];
