import { Routes } from '@angular/router';

export const EVENTS_ROUTES: Routes = [
  {
    path: '',
    redirectTo: '/holidays',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: '/holidays'
  }
];
