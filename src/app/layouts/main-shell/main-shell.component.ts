import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd, ActivatedRoute } from '@angular/router';
import { MaterialModule } from '../../shared/modules/material/material.module';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { Observable, Subscription } from 'rxjs';
import { map, take, filter } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import type { User } from '../../core/services/auth.service';
import { ErrorHandlerService } from '../../core/services/error-handler.service';
import { PermissionService } from '../../core/services/permission.service';
import { BranchService } from '../../features/branches/services/branch.service';
import { UserPreferenceService } from '../../core/services/user-preference.service';
import { ThemeService } from '../../core/services/theme.service';
import { AcademicYearContextService } from '../../core/services/academic-year-context.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AcademicYear } from '../../features/settings/services/academic-year.service';
import { THEMES, THEME_OPTIONS, DEFAULT_THEME, BREAKPOINTS, ThemeColors } from '../../shared/config/theme.config';
import { ImpersonationService } from '../../company-portal/services/impersonation.service';
import { CompanyAuthService } from '../../company-portal/services/company-auth.service';
import { NotificationBellComponent } from '../../features/communications/components/notification-bell/notification-bell.component';

// Menu item interface
interface MenuItem {
  icon: string;
  label: string;
  route: string;
  /** If true, show for any authenticated user (skip permission check). */
  public?: boolean;
  permission?: string | string[];
  permissionMode?: 'any' | 'all';
  /** Show for these roles even when the permission slug is missing (matches mobile drawer). */
  roles?: User['role'][];
  tooltip?: string;
}

interface NavGroup {
  id: string;
  label: string;
  icon: string;
  type: 'list' | 'category' | 'footer';
  items: MenuItem[];
}

@Component({
  selector: 'app-main-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MaterialModule, HasPermissionDirective, NotificationBellComponent],
  templateUrl: './main-shell.component.html',
  styleUrls: ['./main-shell.component.scss']
})
export class MainShellComponent implements OnInit, OnDestroy {
  isHandset$: Observable<boolean>;
  isSidebarCollapsed = true; // Start collapsed by default (icons only on desktop, hidden on mobile/tablet)
  selectedTheme = DEFAULT_THEME;
  isTablet = false;
  isMobile = false;
  currentRoute = '';  // Track current route for active state
  isImpersonating = false; // Track impersonation state
  academicYears: AcademicYear[] = [];
  selectedAcademicYearId: string | number | null = null;
  selectedAcademicYearName = '';
  isPastAcademicYear = false;
  /** When the active route sets data.hideSidebar, render full-width (e.g. global search). */
  hideSidebar = false;
  mobileSearchOpen = false;

  // Subscriptions for cleanup
  private routerSubscription?: Subscription;
  private breakpointSubscription?: Subscription;
  private permissionsSubscription?: Subscription;
  private flyoutLeaveTimer?: ReturnType<typeof setTimeout>;
  flyoutGroup: NavGroup | null = null;
  flyoutTop = 0;
  flyoutLeft = 0;
  hoverChipLabel: string | null = null;
  hoverChipTop = 0;
  hoverChipLeft = 0;
  private expandedCategoryIds = new Set<string>();
  hoveredCategoryId: string | null = null;

  // Data-driven navigation: primary items, category groups, then Settings footer.
  // Promotions and Imports live in Settings, not in the main sidebar.
  navGroups: NavGroup[] = [
    {
      id: 'primary',
      label: '',
      icon: '',
      type: 'list',
      items: [
        { icon: 'dashboard', label: 'Dashboard', route: '/dashboard', permission: 'dashboard.view' },
        { icon: 'how_to_reg', label: 'Admissions', route: '/admissions', permission: ['admissions.view', 'admissions.create'], permissionMode: 'any' },
        { icon: 'school', label: 'Students', route: '/students', permission: ['students.view', 'students.create'], permissionMode: 'any' },
        { icon: 'person', label: 'My Profile', route: '/students', public: false, roles: ['Student'] },
        { icon: 'person', label: 'Teachers', route: '/teachers', permission: ['teachers.view', 'accounts.view'], permissionMode: 'any' },
        { icon: 'groups', label: 'Groups', route: '/groups', permission: 'groups.view' }
      ]
    },
    {
      id: 'academic',
      label: 'Academic Management',
      icon: 'school',
      type: 'category',
      items: [
        { icon: 'business', label: 'Branches', route: '/branches', permission: ['branches.view', 'branches.create'], permissionMode: 'any' },
        { icon: 'grade', label: 'Classes (Grades)', route: '/grades', permission: 'grades.view', tooltip: 'Classes (Grades)' },
        { icon: 'view_module', label: 'Sections', route: '/sections', permission: 'sections.view' },
        { icon: 'subject', label: 'Subjects', route: '/subjects', permission: 'subjects.view' },
        { icon: 'business', label: 'Departments', route: '/departments', permission: 'departments.view' },
        {
          icon: 'schedule',
          label: 'Timetable',
          route: '/timetable',
          permission: ['timetable.view', 'timetable.create', 'timetable.manage'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Student', 'Staff']
        },
        {
          icon: 'assignment_turned_in',
          label: 'Assignments',
          route: '/assignments',
          permission: ['assignments.view', 'assignments.create'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin', 'Teacher', 'Student', 'Staff']
        },
        { icon: 'assignment', label: 'Exams', route: '/exams', permission: ['exams.view', 'exams.create', 'exams.results'], permissionMode: 'any' }
      ]
    },
    {
      id: 'management',
      label: 'Management',
      icon: 'manage_accounts',
      type: 'category',
      items: [
        { icon: 'fact_check', label: 'Attendance', route: '/attendance', permission: ['student_attendance.view', 'student_attendance.mark', 'teacher_attendance.view', 'teacher_attendance.mark'], permissionMode: 'any' },
        { icon: 'event_busy', label: 'Leaves', route: '/leaves', permission: ['leaves.view', 'leaves.create'], permissionMode: 'any' },
        { icon: 'event', label: 'Holidays', route: '/holidays', permission: 'holidays.view' },
        { icon: 'badge', label: 'ID Cards', route: '/id-cards', permission: ['id_cards.view', 'id_cards.verify'], permissionMode: 'any' },
        { icon: 'payments', label: 'Fees', route: '/fees', permission: ['fees.view', 'fees.collect', 'fees.report'], permissionMode: 'any' },
        { icon: 'account_balance', label: 'Accounts', route: '/accounts', permission: ['accounts.view', 'transactions.view'], permissionMode: 'any' },
        // Invoice module is unused in the current school app. Fees and Accounts cover finance.
        // { icon: 'receipt_long', label: 'Invoices', route: '/invoices', permission: ['invoices.view', 'invoices.create'], permissionMode: 'any' },
        { icon: 'swap_horiz', label: 'Branch Transfers', route: '/branch-transfers', permission: 'branches.view', roles: ['SuperAdmin', 'BranchAdmin'] },
        { icon: 'local_library', label: 'Library', route: '/library', permission: ['library.view', 'library.create'], permissionMode: 'any' },
        { icon: 'directions_bus', label: 'Transport', route: '/transport', permission: ['transport.view', 'transport.create'], permissionMode: 'any' }
      ]
    },
    {
      id: 'communication',
      label: 'Communication Center',
      icon: 'forum',
      type: 'category',
      items: [
        {
          icon: 'notifications',
          label: 'Notifications',
          route: '/notifications',
          permission: 'notifications.view',
          roles: ['Student', 'Teacher']
        },
        {
          icon: 'notifications_active',
          label: 'Campaigns',
          route: '/notification-campaigns',
          permission: ['notifications.view', 'notifications.create'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin', 'Staff']
        },
        { icon: 'hub', label: 'Bulk Management', route: '/bulk-management', permission: 'bulk_management.view', tooltip: 'Bulk Management' },
        {
          icon: 'policy',
          label: 'Audit Log',
          route: '/audit-logs',
          permission: ['audit_logs.view', 'settings.view'],
          permissionMode: 'any',
          roles: ['SuperAdmin', 'BranchAdmin']
        }
      ]
    },
    {
      id: 'system',
      label: '',
      icon: 'settings',
      type: 'footer',
      items: [
        {
          icon: 'settings',
          label: 'Settings',
          route: '/settings',
          permission: ['settings.view', 'roles.view', 'permissions.view', 'users.view', 'promotions.view', 'import.view'],
          permissionMode: 'any'
        }
      ]
    }
  ];

  get menuItems(): MenuItem[] {
    return this.navGroups.flatMap(group => group.items);
  }
  
  // Theme options and definitions imported from config
  themeOptions = THEME_OPTIONS;
  themes = THEMES;

  
  constructor(
    private breakpointObserver: BreakpointObserver,
    private authService: AuthService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private errorHandler: ErrorHandlerService,
    public permissionService: PermissionService,
    private userPreferenceService: UserPreferenceService,
    private themeService: ThemeService,
    private cdr: ChangeDetectorRef,
    private impersonationService: ImpersonationService,
    private companyAuthService: CompanyAuthService,
    private academicYearContext: AcademicYearContextService,
    private branchService: BranchService
  ) {
    this.isHandset$ = this.breakpointObserver.observe(Breakpoints.Handset)
      .pipe(map(result => result.matches));
  }
  
  ngOnInit() {
    // Initialize sidebar state - always start collapsed
    this.isSidebarCollapsed = true;
    
    // Detect screen size
    this.breakpointSubscription = this.breakpointObserver.observe([
      Breakpoints.Handset,
      Breakpoints.Tablet
    ]).subscribe(() => {
      this.isMobile = this.breakpointObserver.isMatched(Breakpoints.Handset);
      this.isTablet = this.breakpointObserver.isMatched(Breakpoints.Tablet);
      
      // On mobile or tablet, sidebar should be hidden (collapsed)
      if (this.isMobile || this.isTablet || window.innerWidth <= BREAKPOINTS.TABLET_MAX) {
        this.isSidebarCollapsed = true;
      }
    });
    
    // Listen to router events to update current route
    this.routerSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      // Update current route for active state checking
      this.currentRoute = event.urlAfterRedirects || event.url;
      this.hideSidebar = this.readHideSidebar();
      this.syncExpandedCategory();
      this.refreshPermissionFlags();
      // Force change detection to update active states
      this.cdr.detectChanges();
    });

    // Set initial route
    this.currentRoute = this.router.url;
    this.hideSidebar = this.readHideSidebar();
    this.syncExpandedCategory();
    
    // Ensure permissions are loaded
    const currentUser = this.authService.currentUser();
    if (currentUser && currentUser.id) {
      this.permissionService.loadUserPermissions(currentUser.id).subscribe();
    }
    this.permissionsSubscription = this.permissionService.permissions$.subscribe(() => this.cdr.detectChanges());

    const cachedPrefs = this.userPreferenceService.hydrateFromCache();
    if (cachedPrefs?.theme) {
      this.selectedTheme = cachedPrefs.theme;
      this.themeService.loadThemeFromPreferences();
    }

    // Load user preferences from backend
    this.loadUserPreferences();
    
    // Check if impersonating
    this.checkImpersonationStatus();

    // Academic year context: subscribe to selected year and load list for switcher
    if (!this.isStudentRole() && !this.isDriverRole()) {
      this.academicYearContext.selectedYear$.subscribe(y => {
        this.selectedAcademicYearId = y?.id ?? null;
        this.selectedAcademicYearName = y?.name ?? '';
        this.isPastAcademicYear = this.isAcademicYearPast(y);
        this.cdr.detectChanges();
      });
      const cachedYears = this.academicYearContext.hydrateYearsFromCache();
      if (cachedYears.length > 0) {
        this.academicYears = cachedYears;
      }
      this.academicYearContext.loadYearsForSwitcher().subscribe(years => {
        this.academicYears = years;
        this.cdr.detectChanges();
      });
    }
  }

  toggleMobileSearch(): void {
    this.mobileSearchOpen = !this.mobileSearchOpen;
    if (this.mobileSearchOpen) {
      setTimeout(() => {
        const input = document.getElementById('mobileGlobalSearchInput') as HTMLInputElement;
        if (input) {
          input.focus();
        }
      }, 100);
    }
  }

  closeMobileSearch(): void {
    this.mobileSearchOpen = false;
  }

  /**
   * Navigate to the full-width global search results page.
   * Triggered from the header search box (Enter or the search icon).
   */
  onGlobalSearch(term: string): void {
    const q = (term || '').trim();
    if (q.length < 2) {
      return;
    }
    this.closeMobileSearch();
    this.router.navigate(['/search'], { queryParams: { q } });
  }

  /**
   * Walk to the deepest activated route and read its data.hideSidebar flag.
   */
  private readHideSidebar(): boolean {
    let route = this.activatedRoute.firstChild;
    let value = false;
    while (route) {
      if (route.snapshot.data && 'hideSidebar' in route.snapshot.data) {
        value = !!route.snapshot.data['hideSidebar'];
      }
      route = route.firstChild;
    }
    return value;
  }

  onAcademicYearChange(yearId: string | number): void {
    const year = this.academicYears.find(y => String(y.id) === String(yearId));
    if (year) {
      this.academicYearContext.setSelected(year);
      this.selectedAcademicYearId = yearId;
      this.selectedAcademicYearName = year.name;
      this.isPastAcademicYear = this.isAcademicYearPast(year);
      this.cdr.detectChanges();
      this.errorHandler.showSuccess(`Academic year set to ${year.name}`);
    }
  }

  /** Past = ended and not the designated current working year (matches backend AcademicYear::isPast). */
  private isAcademicYearPast(year: AcademicYear | null | undefined): boolean {
    if (!year?.end_date) {
      return false;
    }
    if (year.is_current) {
      return false;
    }
    const end = new Date(year.end_date);
    end.setHours(23, 59, 59, 999);
    return end < new Date();
  }

  /**
   * Check if currently in impersonation mode
   */
  checkImpersonationStatus(): void {
    // Simply check if impersonation token exists
    // Don't call API because we're using school API, not company portal API
    this.isImpersonating = this.impersonationService.hasImpersonationToken();
    this.cdr.detectChanges();
  }
  
  /**
   * Exit impersonation and return to company portal
   */
  exitImpersonation(): void {
    this.impersonationService.exitImpersonation().subscribe({
      next: (response) => {
        if (response.success) {
          // Restore company portal token
          localStorage.removeItem('company_portal_token');
          localStorage.removeItem('company_portal_token_backup');
          localStorage.removeItem('impersonation_token');
          localStorage.removeItem('auth_token');
          localStorage.removeItem('is_impersonating');
          localStorage.removeItem('current_user'); // Clear school user data
          
          // Redirect to company portal schools list
          window.location.href = '/company-portal/schools';
        } else {
          this.errorHandler.showError('Failed to exit impersonation');
        }
      },
      error: () => {
        // Even on error, try to restore and redirect
        localStorage.removeItem('company_portal_token');
        localStorage.removeItem('company_portal_token_backup');
        localStorage.removeItem('impersonation_token');
        localStorage.removeItem('auth_token');
        localStorage.removeItem('is_impersonating');
        localStorage.removeItem('current_user');
        
        window.location.href = '/company-portal/schools';
      }
    });
  }
  
  @HostListener('window:focus')
  onWindowFocus(): void {
    this.refreshPermissionFlags();
  }

  private refreshPermissionFlags(): void {
    const currentUser = this.authService.currentUser();
    if (!currentUser?.id) {
      return;
    }
    this.permissionService.refreshPermissions(currentUser.id).subscribe({
      next: () => this.resetDisallowedOperatingCampus()
    });
  }

  private resetDisallowedOperatingCampus(): void {
    const operating = this.permissionService.operatingBranchId();
    if (!operating || operating === 'all') {
      return;
    }
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (response) => {
        const branches = response.data || [];
        const stillAllowed = branches.some(branch => String(branch.id) === String(operating));
        if (!stillAllowed) {
          const fallback = response.can_select_branch ? 'all' : (branches[0]?.id ?? null);
          const user = this.authService.currentUser();
          if (user?.id) {
            this.permissionService.applyCampusSelection(user.id, fallback).subscribe();
          }
        }
      }
    });
  }

  ngOnDestroy() {
    this.clearFlyoutTimer();
    // Clean up subscriptions to prevent memory leaks
    this.routerSubscription?.unsubscribe();
    this.breakpointSubscription?.unsubscribe();
    this.permissionsSubscription?.unsubscribe();
  }
  
  /**
   * Check if a route is currently active (IMPROVED - PRECISE MATCHING)
   */
  isRouteActive(route: string): boolean {
    // Get the current route without query params or fragments
    const currentPath = this.currentRoute.split('?')[0].split('#')[0];
    
    return this.checkRouteMatch(currentPath, route);
  }
  
  /**
   * Precise route matching logic
   */
  private checkRouteMatch(currentPath: string, menuRoute: string): boolean {
    // For dashboard, use exact match
    if (menuRoute === '/dashboard') {
      return currentPath === menuRoute || currentPath === '/' || currentPath === '';
    }

    // For other routes:
    // 1. Current path must start with menu route
    // 2. Next character must be '/' or end of string (prevents partial matches)
    //
    // Examples:
    // - currentPath='/grades', menuRoute='/grades' → TRUE
    // - currentPath='/grades/1', menuRoute='/grades' → TRUE
    // - currentPath='/students', menuRoute='/grades' → FALSE
    // - currentPath='/students', menuRoute='/student' → FALSE (prevents partial match)
    
    if (!currentPath.startsWith(menuRoute)) {
      return false; // Doesn't start with menu route
    }
    
    // Check next character after menu route
    const nextChar = currentPath.charAt(menuRoute.length);
    
    // Valid if: exact match (nextChar='') OR next char is '/' (child route)
    return nextChar === '' || nextChar === '/';
  }
  
  /**
   * Load user preferences from backend and apply theme
   */
  private loadUserPreferences() {
    this.userPreferenceService.loadPreferences().subscribe({
      next: (response) => {
        if (response.success && response.data) {
          // Apply the theme from backend preferences
          this.selectedTheme = response.data.theme;
          this.applyTheme(response.data.theme);
          // Academic year: keep localStorage selection on refresh; default to current year if empty
          if (this.academicYearContext.effectiveYearId() == null) {
            this.academicYearContext.loadCurrent();
          }
        } else {
          this.loadThemeFromLocalStorage();
          if (this.academicYearContext.effectiveYearId() == null) {
            this.academicYearContext.loadCurrent();
          }
        }
      },
      error: () => {
        this.loadThemeFromLocalStorage();
        if (this.academicYearContext.effectiveYearId() == null) {
          this.academicYearContext.loadCurrent();
        }
      }
    });
  }
  
  /**
   * Fallback: Load theme from localStorage
   */
  private loadThemeFromLocalStorage() {
    const savedTheme = localStorage.getItem('selectedTheme');
    if (savedTheme) {
      this.selectedTheme = savedTheme;
      this.applyTheme(savedTheme);
    }
  }
  
  toggleSidebar() {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    this.closeFlyout();
    this.onLeafLeave();
  }

  get isRailCollapsed(): boolean {
    return this.isSidebarCollapsed && !this.isMobileOrTablet();
  }

  isGroupVisible(group: NavGroup): boolean {
    return group.items.some(item => this.isMenuItemVisible(item));
  }

  visibleItems(group: NavGroup): MenuItem[] {
    return group.items.filter(item => this.isMenuItemVisible(item));
  }

  isCategoryActive(group: NavGroup): boolean {
    return group.items.some(item => this.isMenuItemVisible(item) && this.isRouteActive(item.route));
  }

  isCategoryExpanded(group: NavGroup): boolean {
    if (this.isRailCollapsed) {
      return false;
    }
    return this.hoveredCategoryId === group.id
      || this.expandedCategoryIds.has(group.id)
      || this.isCategoryActive(group);
  }

  toggleCategory(group: NavGroup, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isRailCollapsed) {
      return;
    }
    if (this.expandedCategoryIds.has(group.id)) {
      this.expandedCategoryIds.delete(group.id);
    } else {
      this.expandedCategoryIds.add(group.id);
    }
  }

  onGroupEnter(group: NavGroup, event: Event): void {
    if (group.type !== 'category') {
      return;
    }
    this.clearFlyoutTimer();
    this.hoveredCategoryId = group.id;
    if (!this.isRailCollapsed) {
      this.cdr.detectChanges();
      return;
    }
    this.onLeafLeave();
    const target = (event.currentTarget as HTMLElement).querySelector('.nav-parent') as HTMLElement
      || event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    this.flyoutGroup = group;
    this.flyoutTop = this.clampFlyoutTop(rect.top, 240);
    this.flyoutLeft = rect.right + 8;
    this.cdr.detectChanges();
  }

  onGroupLeave(): void {
    if (this.isRailCollapsed) {
      this.scheduleFlyoutClose();
      return;
    }
    this.clearFlyoutTimer();
    this.flyoutLeaveTimer = setTimeout(() => {
      this.hoveredCategoryId = null;
      this.cdr.detectChanges();
    }, 180);
  }

  keepFlyout(): void {
    this.clearFlyoutTimer();
  }

  scheduleFlyoutClose(): void {
    this.clearFlyoutTimer();
    this.flyoutLeaveTimer = setTimeout(() => {
      this.closeFlyout();
      this.hoveredCategoryId = null;
      this.cdr.detectChanges();
    }, 220);
  }

  onLeafEnter(item: MenuItem, event: Event): void {
    if (!this.isRailCollapsed) {
      return;
    }
    this.closeFlyout();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hoverChipLabel = item.tooltip || item.label;
    this.hoverChipTop = rect.top + rect.height / 2;
    this.hoverChipLeft = rect.right + 10;
  }

  onLeafLeave(): void {
    this.hoverChipLabel = null;
  }

  private closeFlyout(): void {
    this.clearFlyoutTimer();
    this.flyoutGroup = null;
    this.hoveredCategoryId = null;
  }

  private clampFlyoutTop(top: number, estimatedHeight: number): number {
    const maxTop = window.innerHeight - estimatedHeight - 16;
    return Math.max(64, Math.min(top, maxTop));
  }

  private syncExpandedCategory(): void {
    for (const group of this.navGroups) {
      if (group.type === 'category' && this.isCategoryActive(group)) {
        this.expandedCategoryIds.add(group.id);
      }
    }
  }

  private clearFlyoutTimer(): void {
    if (this.flyoutLeaveTimer) {
      clearTimeout(this.flyoutLeaveTimer);
      this.flyoutLeaveTimer = undefined;
    }
  }
  
  /**
   * Handle sidenav closed event (for mobile overlay mode)
   */
  onSidenavClosed(): void {
    // On mobile, when user clicks outside, set as collapsed
    this.isHandset$.pipe(take(1)).subscribe(isHandset => {
      if (isHandset) {
        this.isSidebarCollapsed = true;
      }
    });
  }
  
  /**
   * Handle menu item click - close sidebar on mobile/tablet only
   */
  onMenuItemClick(): void {
    this.closeFlyout();
    this.onLeafLeave();
    // Check if on mobile or tablet (max-width: 960px)
    if (this.isMobileOrTablet()) {
      this.isSidebarCollapsed = true;
    }
    // On desktop, keep sidebar in current state (collapsed or expanded)
  }
  
  /**
   * Check if current view is mobile or tablet
   */
  isMobileOrTablet(): boolean {
    return window.innerWidth <= BREAKPOINTS.TABLET_MAX;
  }
  
  onThemeChange(theme: string) {
    this.selectedTheme = theme;
    this.applyTheme(theme);
    
    // Save to localStorage (instant feedback)
    localStorage.setItem('selectedTheme', theme);
    
    // Save to backend (user-wise persistent theme across refresh/devices)
    this.userPreferenceService.updatePreferences({ theme }).subscribe({
      next: (response) => {
        if (response.success && response.data?.theme) {
          this.selectedTheme = response.data.theme;
          localStorage.setItem('selectedTheme', response.data.theme);
          this.applyTheme(response.data.theme);
        }

        const themeName = this.themeOptions.find(t => t.value === this.selectedTheme)?.label || this.selectedTheme;
        this.errorHandler.showSuccess(`Theme changed to ${themeName} successfully!`);
      },
      error: () => {
        // Keep local selection if backend update fails
        const themeName = this.themeOptions.find(t => t.value === theme)?.label || theme;
        this.errorHandler.showInfo(`Theme applied locally as ${themeName}. It could not be saved to your account.`);
      }
    });
  }
  
  applyTheme(themeName: string) {
    // Validate theme name before accessing
    if (!this.themes[themeName as keyof typeof this.themes]) {
      themeName = DEFAULT_THEME;
    }
    
    const theme = this.themes[themeName as keyof typeof this.themes];
    if (theme) {
      const root = document.documentElement;
      
      // Update CSS variables
      root.style.setProperty('--primary-color', theme.primary);
      root.style.setProperty('--primary-light', theme.primaryLight);
      root.style.setProperty('--primary-dark', theme.primaryDark);
      root.style.setProperty('--accent-color', theme.accent);
      root.style.setProperty('--accent-light', theme.accentLight);
      root.style.setProperty('--accent-dark', theme.accentDark);
      root.style.setProperty('--neutral-color', theme.neutral);
      root.style.setProperty('--surface-color', theme.surface);
      root.style.setProperty('--soft-surface-color', theme.softSurface);
      root.style.setProperty('--card-background', theme.surface);
      root.style.setProperty('--success-color', theme.success);
      root.style.setProperty('--warning-color', theme.warning);
      root.style.setProperty('--error-color', theme.danger);
      root.style.setProperty('--info-color', theme.info);
      this.themeService.currentTheme.set(themeName);
      
      // Update Material toolbar background dynamically
      const toolbar = document.querySelector('.app-header') as HTMLElement;
      if (toolbar) {
        toolbar.style.backgroundColor = theme.primary;
      }
      
      // Update hover effect on sidebar items
      this.updateSidebarStyles(theme);
    }
  }
  
  updateSidebarStyles(theme: ThemeColors) {
    const styleId = 'dynamic-theme-styles';
    let styleElement = document.getElementById(styleId) as HTMLStyleElement;
    
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = styleId;
      document.head.appendChild(styleElement);
    }
    
    styleElement.innerHTML = `
      .mat-mdc-list-item.active {
        background-color: ${theme.primary}1A !important;
        color: ${theme.primary} !important;
      }
      
      .mat-mdc-list-item.active mat-icon {
        color: ${theme.primary} !important;
      }
      
      .mat-mdc-list-item:hover {
        background-color: ${theme.primary}0D !important;
      }

      .app-sidenav .nav-parent,
      .app-sidenav .nav-leaf,
      .app-sidenav .nav-child {
        background-color: transparent !important;
      }

      .app-sidenav .nav-parent:hover,
      .app-sidenav .nav-leaf:hover,
      .app-sidenav .nav-child:hover {
        background-color: ${theme.primary}12 !important;
      }

      .app-sidenav .nav-parent.active,
      .app-sidenav .nav-leaf.active,
      .app-sidenav .nav-child.active {
        background-color: ${theme.primary}1F !important;
        color: ${theme.primary} !important;
        box-shadow: none !important;
      }

      .app-sidenav .nav-parent-icon,
      .app-sidenav .nav-leaf-icon {
        color: color-mix(in srgb, ${theme.primary} 38%, #64748b) !important;
      }

      .app-sidenav .nav-parent.active .nav-parent-icon,
      .app-sidenav .nav-leaf.active .nav-leaf-icon,
      .app-sidenav .nav-parent:hover .nav-parent-icon,
      .app-sidenav .nav-leaf:hover .nav-leaf-icon {
        color: ${theme.primary} !important;
      }
      
      .mat-toolbar.mat-primary,
      .app-header {
        background-color: ${theme.primary} !important;
      }
      
      .mat-mdc-raised-button.mat-primary,
      .mat-mdc-unelevated-button.mat-primary {
        background-color: ${theme.primary} !important;
        color: white !important;
      }
      
      .mat-mdc-raised-button.mat-primary .mdc-button__label,
      .mat-mdc-unelevated-button.mat-primary .mdc-button__label {
        color: white !important;
      }
      
      .mat-mdc-raised-button.mat-primary mat-icon,
      .mat-mdc-raised-button.mat-primary .mat-icon,
      .mat-mdc-unelevated-button.mat-primary mat-icon,
      .mat-mdc-unelevated-button.mat-primary .mat-icon {
        color: white !important;
      }
      
      .mat-mdc-raised-button.mat-accent,
      .mat-mdc-unelevated-button.mat-accent {
        background-color: ${theme.accent} !important;
        color: white !important;
      }
      
      .mat-mdc-raised-button.mat-accent .mdc-button__label,
      .mat-mdc-unelevated-button.mat-accent .mdc-button__label {
        color: white !important;
      }
      
      .mat-mdc-raised-button.mat-accent mat-icon,
      .mat-mdc-raised-button.mat-accent .mat-icon,
      .mat-mdc-unelevated-button.mat-accent mat-icon,
      .mat-mdc-unelevated-button.mat-accent .mat-icon {
        color: white !important;
      }
      
      .export-btn:not(.export-btn-solid) {
        border-color: ${theme.primary} !important;
        color: ${theme.primary} !important;
      }
      
      .export-btn:not(.export-btn-solid):hover {
        background-color: ${theme.primary} !important;
        color: white !important;
      }

      .export-btn-solid {
        background-color: ${theme.primary} !important;
        border-color: ${theme.primary} !important;
        color: #ffffff !important;
      }

      .export-btn-solid mat-icon,
      .export-btn-solid .mat-icon {
        color: #ffffff !important;
      }

      .export-btn-solid:hover:not(:disabled) {
        background-color: ${theme.primaryDark} !important;
        border-color: ${theme.primaryDark} !important;
        color: #ffffff !important;
      }
      
      .mat-mdc-progress-spinner circle {
        stroke: ${theme.primary} !important;
      }
      
      /* Form fields and inputs */
      .mat-mdc-form-field:not(.mat-form-field-disabled) .mat-mdc-text-field-wrapper:hover .mdc-notched-outline .mdc-notched-outline__leading,
      .mat-mdc-form-field:not(.mat-form-field-disabled) .mat-mdc-text-field-wrapper:hover .mdc-notched-outline .mdc-notched-outline__notch,
      .mat-mdc-form-field:not(.mat-form-field-disabled) .mat-mdc-text-field-wrapper:hover .mdc-notched-outline .mdc-notched-outline__trailing {
        border-color: ${theme.primary} !important;
      }
      
      .mat-mdc-form-field.mat-focused .mdc-notched-outline .mdc-notched-outline__leading,
      .mat-mdc-form-field.mat-focused .mdc-notched-outline .mdc-notched-outline__notch,
      .mat-mdc-form-field.mat-focused .mdc-notched-outline .mdc-notched-outline__trailing {
        border-color: ${theme.primary} !important;
      }
      
      .mat-mdc-form-field.mat-focused .mat-mdc-form-field-label,
      .mat-mdc-form-field.mat-focused .mat-mdc-floating-label {
        color: ${theme.primary} !important;
      }
      
      .mat-mdc-form-field.mat-form-field-appearance-outline.mat-focused .mdc-floating-label {
        color: ${theme.primary} !important;
      }
      
      .mat-mdc-select-arrow {
        color: ${theme.primary} !important;
      }
      
      /* All form field labels */
      .mat-mdc-form-field .mdc-floating-label--float-above {
        color: ${theme.primary} !important;
      }
      
      .mat-mdc-option.mat-mdc-option-active,
      .mat-mdc-option:hover:not(.mat-mdc-option-disabled) {
        background-color: ${theme.primary}1A !important;
      }
      
      .mat-mdc-option.mat-selected:not(.mat-mdc-option-multiple) {
        background-color: ${theme.primary}1A !important;
        color: ${theme.primary} !important;
      }
      
      .mat-primary .mat-pseudo-checkbox-checked,
      .mat-primary .mat-pseudo-checkbox-indeterminate {
        background-color: ${theme.primary} !important;
      }
      
      .mat-primary .mat-pseudo-checkbox-checked::after,
      .mat-primary .mat-pseudo-checkbox-indeterminate::after {
        border-color: white !important;
      }
      
      /* Checkbox and radio buttons */
      .mat-mdc-checkbox.mat-accent .mdc-checkbox__native-control:enabled:checked~.mdc-checkbox__background,
      .mat-mdc-checkbox.mat-accent .mdc-checkbox__native-control:enabled:indeterminate~.mdc-checkbox__background {
        background-color: ${theme.primary} !important;
        border-color: ${theme.primary} !important;
      }
      
      .mat-mdc-radio-button.mat-accent .mdc-radio__native-control:enabled:checked+.mdc-radio__background .mdc-radio__outer-circle {
        border-color: ${theme.primary} !important;
      }
      
      .mat-mdc-radio-button.mat-accent .mdc-radio__native-control:enabled+.mdc-radio__background .mdc-radio__inner-circle {
        border-color: ${theme.primary} !important;
      }
      
      /* Slider */
      .mat-mdc-slider.mat-accent {
        --mdc-slider-handle-color: ${theme.primary};
        --mdc-slider-focus-handle-color: ${theme.primary};
        --mdc-slider-hover-handle-color: ${theme.primary};
        --mdc-slider-active-track-color: ${theme.primary};
        --mdc-slider-inactive-track-color: ${theme.primary};
      }
      
      /* Links */
      a:not(.mat-mdc-button):not(.mat-mdc-list-item):not(.app-nav-item):not(.nav-leaf):not(.nav-child) {
        color: ${theme.primary} !important;
      }
      
      /* Theme preview icons - exclude from theme coloring */
      .mat-mdc-option .theme-color-icon {
        /* Don't override - let inline styles work */
      }
    `;
  }
  
  /**
   * Logout user
   */
  onLogout(): void {
    if (confirm('Are you sure you want to logout?')) {
      this.authService.logout().subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess('Logged out successfully');
            // Redirect is handled by clearSession in auth service
          }
        },
        error: () => {
          // Session is cleared even on error
          this.errorHandler.showInfo('Logged out');
        }
      });
    }
  }
  
  /**
   * Navigate to profile
   */
  onProfile(): void {
    void this.router.navigateByUrl('/profile');
  }
  
  /**
   * Navigate to settings
   */
  onSettings(): void {
    this.router.navigate(['/settings']);
  }
  
  /**
   * Get user display name
   */
  getUserDisplayName(): string {
    const user = this.authService.currentUser();
    if (user) {
      return `${user.first_name} ${user.last_name}`;
    }
    return 'User';
  }
  
  /**
   * Get user email
   */
  getUserEmail(): string {
    const user = this.authService.currentUser();
    return user?.email || '';
  }
  
  /**
   * Get user role
   */
  getUserRole(): string {
    const user = this.authService.currentUser();
    return user?.role || '';
  }
  
  /**
   * Get user initials (e.g., "Murali Nakka" => "MN")
   */
  getUserInitials(): string {
    const user = this.authService.currentUser();
    if (user && user.first_name && user.last_name) {
      const firstInitial = user.first_name.charAt(0).toUpperCase();
      const lastInitial = user.last_name.charAt(0).toUpperCase();
      return `${firstInitial}${lastInitial}`;
    }
    return 'U'; // Default fallback
  }
  
  /**
   * Check if current user is a student
   */
  isStudentRole(): boolean {
    const user = this.authService.currentUser();
    return user?.role === 'Student';
  }

  /**
   * Check if current user is a driver
   */
  isDriverRole(): boolean {
    const user = this.authService.currentUser();
    return user?.role === 'Driver';
  }

  /**
   * Same rule as the mobile drawer: a role menu stays visible even if the
   * assignment permission slug is missing from the cached permission list.
   */
  isMenuItemVisible(item: MenuItem): boolean {
    // Drivers see only Transport in sidebar navigation
    if (this.isDriverRole()) {
      return item.route === '/transport';
    }

    if (this.isStudentRole()) {
      if (item.label === 'Students') {
        return false;
      }
      const studentRoutes = new Set([
        '/dashboard',
        '/students',
        '/timetable',
        '/assignments',
        '/exams',
        '/attendance',
        '/leaves',
        '/holidays',
        '/id-cards',
        '/fees',
        '/library',
        '/transport',
        '/notifications'
      ]);
      return studentRoutes.has(item.route);
    }

    if (item.public) {
      return true;
    }

    const role = this.authService.currentUser()?.role;
    if (item.roles?.length) {
      if (!role || !item.roles.includes(role)) {
        return false;
      }
      if (!item.permission) {
        return true;
      }
      const rolePermissions = Array.isArray(item.permission) ? item.permission : [item.permission];
      return rolePermissions.some(permission =>
        this.permissionService.isModuleEnabled(this.permissionService.moduleSlugFromPermission(permission))
      );
    }

    if (!item.permission) {
      return false;
    }

    const permissions = Array.isArray(item.permission) ? item.permission : [item.permission];
    this.permissionService.userPermissions();

    if ((item.permissionMode || 'all') === 'any') {
      return this.permissionService.hasAnyPermission(permissions);
    }
    return this.permissionService.hasAllPermissions(permissions);
  }
}

