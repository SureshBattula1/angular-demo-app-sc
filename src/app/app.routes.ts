import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';

export const routes: Routes = [
  {
    path: 'company-portal',
    loadChildren: () => import('./company-portal/company-portal.routes').then(m => m.COMPANY_PORTAL_ROUTES)
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES)
  },
  {
    path: '',
    redirectTo: '/dashboard',
    pathMatch: 'full'
  },
  {
    path: '',
    loadComponent: () => import('./layouts/main-shell/main-shell.component').then(m => m.MainShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/communications/pages/notification-center/notification-center.component').then(
            m => m.NotificationCenterComponent
          )
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/pages/profile/profile.component').then(m => m.ProfileComponent)
      },
      {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.routes').then(m => m.DASHBOARD_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'dashboard.view' }
      },
      {
        path: 'branches',
        loadChildren: () => import('./features/branches/branches.routes').then(m => m.BRANCHES_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['branches.view', 'branches.create'], permissionMode: 'any' }
      },
      {
        path: 'groups',
        loadChildren: () => import('./features/groups/groups.routes').then(m => m.GROUPS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'groups.view' }
      },
      {
        path: 'bulk-management',
        loadComponent: () =>
          import('./features/bulk-management/pages/bulk-management-shell/bulk-management-shell.component').then(
            m => m.BulkManagementShellComponent
          ),
        canActivate: [permissionGuard],
        data: { permissions: 'bulk_management.view' }
      },
      {
        path: 'sections',
        loadChildren: () => import('./features/sections/sections.routes').then(m => m.SECTIONS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'sections.view' }
      },
      {
        path: 'grades',
        loadChildren: () => import('./features/grades/grades.routes').then(m => m.GRADES_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'grades.view' }
      },
      {
        path: 'students',
        loadChildren: () => import('./features/students/students.routes').then(m => m.STUDENTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['students.view', 'students.create'], permissionMode: 'any' }
      },
      {
        path: 'promotions',
        loadChildren: () => import('./features/promotions/promotions.routes').then(m => m.PROMOTIONS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['promotions.view', 'promotions.promote', 'students.promote'], permissionMode: 'any' }
      },
      {
        path: 'teachers',
        loadChildren: () => import('./features/teachers/teachers.routes').then(m => m.TEACHERS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['teachers.view', 'accounts.view'], permissionMode: 'any' }
      },
      {
        path: 'subjects',
        loadChildren: () => import('./features/subjects/subjects.routes').then(m => m.SUBJECTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'subjects.view' }
      },
      {
        path: 'departments',
        loadChildren: () => import('./features/departments/departments.routes').then(m => m.DEPARTMENTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'departments.view' }
      },
      {
        path: 'attendance',
        loadChildren: () => import('./features/attendance/attendance.routes').then(m => m.ATTENDANCE_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['student_attendance.view', 'student_attendance.mark', 'teacher_attendance.view', 'teacher_attendance.mark'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'leaves',
        loadChildren: () => import('./features/leaves/leaves.routes').then(m => m.leavesRoutes),
        canActivate: [permissionGuard],
        data: { permissions: ['leaves.view', 'leaves.create'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'accounts',
        loadChildren: () => import('./features/accounts/accounts.routes').then(m => m.ACCOUNTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['accounts.view', 'transactions.view'], permissionMode: 'any' }
      },
      {
        // Invoice module is unused in the current school app. Fees and Accounts cover finance.
        path: 'invoices',
        redirectTo: '/dashboard',
        pathMatch: 'prefix'
      },
      {
        path: 'holidays',
        loadChildren: () => import('./features/holidays/holidays.routes').then(m => m.HOLIDAYS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'holidays.view' }
      },
      {
        path: 'id-cards',
        loadChildren: () => import('./features/id-cards/id-cards.routes').then(m => m.ID_CARD_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['id_cards.view', 'id_cards.verify'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'fees',
        loadChildren: () => import('./features/fees/fees.routes').then(m => m.FEES_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['fees.view', 'fees.collect', 'fees.report'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'assignments',
        loadChildren: () => import('./features/assignments/assignments.routes').then(m => m.ASSIGNMENTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['assignments.view', 'assignments.create'], permissionMode: 'any' }
      },
      {
        path: 'exams',
        loadChildren: () => import('./features/exams/exams.routes').then(m => m.EXAMS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['exams.view', 'exams.create'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'imports',
        loadChildren: () => import('./features/imports/imports.routes').then(m => m.IMPORTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'import.view' }
      },
      {
        path: 'admissions',
        loadChildren: () => import('./features/admissions/admissions.routes').then(m => m.ADMISSIONS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['admissions.view', 'admissions.create'], permissionMode: 'any' }
      },
      {
        path: 'library',
        loadChildren: () => import('./features/library/library.routes').then(m => m.LIBRARY_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'library.view', studentOwnRecord: true }
      },
      {
        path: 'transport',
        loadChildren: () => import('./features/transport/transport.routes').then(m => m.TRANSPORT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['transport.view', 'transport.create'], permissionMode: 'any', studentOwnRecord: true }
      },
      {
        path: 'timetable',
        loadChildren: () => import('./features/timetable/timetable.routes').then(m => m.TIMETABLE_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['timetable.view', 'timetable.create', 'timetable.manage'], permissionMode: 'any' }
      },
      {
        path: 'events',
        loadChildren: () => import('./features/events/events.routes').then(m => m.EVENTS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'holidays.view' }
      },
      {
        path: 'notification-campaigns',
        loadChildren: () => import('./features/notification-campaigns/notification-campaigns.routes').then(m => m.NOTIFICATION_CAMPAIGN_ROUTES),
        canActivate: [permissionGuard],
        data: {
          permissions: ['notifications.view', 'notifications.create'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Staff']
        }
      },
      {
        path: 'communications',
        loadChildren: () => import('./features/communications/communications.routes').then(m => m.COMMUNICATIONS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['notifications.view', 'notifications.create'], permissionMode: 'any' }
      },
      {
        path: 'branch-transfers',
        loadChildren: () => import('./features/branch-transfers/branch-transfers.routes').then(m => m.BRANCH_TRANSFERS_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'branches.view' }
      },
      {
        path: 'audit-logs',
        loadComponent: () =>
          import('./features/settings/pages/audit-logs/audit-log-list/audit-log-list.component').then(
            m => m.AuditLogListComponent
          ),
        canActivate: [permissionGuard],
        data: {
          permissions: ['audit_logs.view', 'settings.view'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin']
        }
      },
      {
        // Full-width global people search (hideSidebar keeps the header but drops the sidebar)
        path: 'search',
        loadChildren: () => import('./features/global-search/global-search.routes').then(m => m.GLOBAL_SEARCH_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: 'search.global', hideSidebar: true }
      }
    ]
  },
  {
    path: 'settings',
    loadChildren: () => import('./features/settings/settings.routes').then(m => m.SETTINGS_ROUTES),
    canActivate: [authGuard]
  },
  {
    path: '**',
    redirectTo: '/dashboard'
  }
];
