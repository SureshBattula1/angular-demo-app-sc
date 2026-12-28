import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';
import { permissionGuard } from '../../core/guards/permission.guard';

export const EXAMS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/exam-entry/exam-entry.component').then(m => m.ExamEntryComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.view' }
  },
  {
    path: 'term/create',
    loadComponent: () => import('./pages/exam-term-form/exam-term-form.component').then(m => m.ExamTermFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.create' }
  },
  {
    path: 'term/edit/:id',
    loadComponent: () => import('./pages/exam-term-form/exam-term-form.component').then(m => m.ExamTermFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.edit' }
  },
  {
    path: 'term/view/:id',
    loadComponent: () => import('./pages/exam-term-view/exam-term-view.component').then(m => m.ExamTermViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.view' }
  },
  {
    path: 'create',
    loadComponent: () => import('./pages/exam-form/exam-form.component').then(m => m.ExamFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.create' }
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./pages/exam-form/exam-form.component').then(m => m.ExamFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.edit' }
  },
  {
    path: 'view/:id',
    loadComponent: () => import('./pages/exam-view/exam-view.component').then(m => m.ExamViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.view' }
  },
  {
    path: 'schedule/create',
    loadComponent: () => import('./pages/exam-schedule-form/exam-schedule-form.component').then(m => m.ExamScheduleFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.create' }
  },
  {
    path: 'schedule/create-group',
    loadComponent: () => import('./pages/exam-schedule-group-form/exam-schedule-group-form.component').then(m => m.ExamScheduleGroupFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.create' }
  },
  {
    path: 'schedule/edit-group/:batchUuid',
    loadComponent: () => import('./pages/exam-schedule-group-edit/exam-schedule-group-edit.component').then(m => m.ExamScheduleGroupEditComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.edit' }
  },
  {
    path: 'schedule/edit/:id',
    loadComponent: () => import('./pages/exam-schedule-form/exam-schedule-form.component').then(m => m.ExamScheduleFormComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.edit' }
  },
  {
    path: 'schedule/view/:id',
    loadComponent: () => import('./pages/exam-schedule-view/exam-schedule-view.component').then(m => m.ExamScheduleViewComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.view' }
  },
  {
    path: 'marks/enter',
    loadComponent: () => import('./pages/enter-marks/enter-marks.component').then(m => m.EnterMarksComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permissions: 'exams.results' }
  }
];
