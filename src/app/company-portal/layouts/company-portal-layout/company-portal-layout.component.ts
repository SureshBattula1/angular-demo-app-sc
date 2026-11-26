import { Component, OnInit, OnDestroy, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { CompanyAuthService, CompanyAdmin } from '../../services/company-auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { DEFAULT_THEME, THEME_OPTIONS } from '../../../shared/config/theme.config';
import { filter, Subscription } from 'rxjs';

export interface CompanyPortalNavItem {
  route: string;
  icon: string;
  label: string;
  exact: boolean;
}

@Component({
  selector: 'app-company-portal-layout',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatFormFieldModule,
    MatSelectModule
  ],
  templateUrl: './company-portal-layout.component.html',
  styleUrl: './company-portal-layout.component.scss'
})
export class CompanyPortalLayoutComponent implements OnInit, OnDestroy {
  /** Match main-shell: icon rail on desktop by default */
  isSidebarCollapsed = true;
  selectedTheme = DEFAULT_THEME;
  readonly themeOptions = THEME_OPTIONS;
  currentUser!: Signal<CompanyAdmin | null>;
  isTablet = false;
  isMobile = false;
  currentRoute = '';

  hoverChipLabel = '';
  hoverChipTop = 0;
  hoverChipLeft = 0;

  readonly navItems: CompanyPortalNavItem[] = [
    { route: '/company-portal/dashboard', icon: 'dashboard', label: 'Dashboard', exact: true },
    { route: '/company-portal/schools', icon: 'school', label: 'Campuses', exact: false },
    { route: '/company-portal/companies', icon: 'business', label: 'Companies', exact: false },
    { route: '/company-portal/impersonation', icon: 'person_search', label: 'Virtual Onboarding', exact: false }
  ];

  private routerSubscription?: Subscription;
  private breakpointSubscription?: Subscription;

  constructor(
    private companyAuthService: CompanyAuthService,
    private breakpointObserver: BreakpointObserver,
    private router: Router,
    private themeService: ThemeService
  ) {
    this.currentUser = this.companyAuthService.currentUser;
  }

  ngOnInit(): void {
    const savedTheme = localStorage.getItem('selectedTheme');
    if (savedTheme) {
      this.selectedTheme = savedTheme;
    }
    this.themeService.applyTheme(this.selectedTheme, false);

    this.breakpointSubscription = this.breakpointObserver.observe([
      Breakpoints.Handset,
      Breakpoints.Tablet
    ]).subscribe(() => {
      this.isMobile = this.breakpointObserver.isMatched(Breakpoints.Handset);
      this.isTablet = this.breakpointObserver.isMatched(Breakpoints.Tablet);

      if (this.isMobileOrTablet()) {
        this.isSidebarCollapsed = true;
      }
    });

    this.routerSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.currentRoute = event.urlAfterRedirects || event.url;
    });

    this.currentRoute = this.router.url;

    if (!this.currentUser()) {
      this.companyAuthService.me().subscribe();
    }
  }

  ngOnDestroy(): void {
    this.routerSubscription?.unsubscribe();
    this.breakpointSubscription?.unsubscribe();
  }

  get isRailCollapsed(): boolean {
    return this.isSidebarCollapsed && !this.isMobileOrTablet();
  }

  toggleSidebar(): void {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    this.onLeafLeave();
  }

  isMobileOrTablet(): boolean {
    return this.isMobile || this.isTablet || window.innerWidth <= 960;
  }

  onSidenavClosed(): void {
    if (this.isMobileOrTablet()) {
      this.isSidebarCollapsed = true;
    }
  }

  onMenuItemClick(): void {
    if (this.isMobileOrTablet()) {
      this.isSidebarCollapsed = true;
    }
    this.onLeafLeave();
  }

  onLeafEnter(item: CompanyPortalNavItem, event: Event): void {
    if (!this.isRailCollapsed) {
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hoverChipLabel = item.label;
    this.hoverChipTop = rect.top + rect.height / 2;
    this.hoverChipLeft = rect.right + 10;
  }

  onLeafLeave(): void {
    this.hoverChipLabel = '';
  }

  logout(): void {
    this.companyAuthService.logout().subscribe();
  }

  getUserName(): string {
    const user = this.currentUser();
    if (user) {
      return `${user.first_name} ${user.last_name}`.trim();
    }
    return 'Company Admin';
  }

  getUserRole(): string {
    const user = this.currentUser();
    if (user?.user_type === 'SupportStaff') {
      return 'Support Staff';
    }
    return 'Company Admin';
  }

  onThemeChange(theme: string): void {
    this.selectedTheme = theme;
    this.themeService.applyTheme(theme, false);
    localStorage.setItem('selectedTheme', theme);
  }

  getUserInitials(): string {
    const user = this.currentUser();
    if (user) {
      const first = user.first_name?.charAt(0) || '';
      const last = user.last_name?.charAt(0) || '';
      return (first + last).toUpperCase() || 'CA';
    }
    return 'CA';
  }
}
