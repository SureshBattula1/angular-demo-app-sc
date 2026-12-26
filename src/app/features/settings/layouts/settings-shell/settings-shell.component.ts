import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { Observable } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { THEMES, DEFAULT_THEME } from '../../../../shared/config/theme.config';

@Component({
  selector: 'app-settings-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MaterialModule, HasPermissionDirective],
  templateUrl: './settings-shell.component.html',
  styleUrls: ['./settings-shell.component.scss']
})
export class SettingsShellComponent implements OnInit, OnDestroy {
  isHandset$: Observable<boolean>;
  isSidebarCollapsed = true;
  selectedTheme = 'ocean-blue';
  isTablet = false;
  isMobile = false;
  hoverChipLabel: string | null = null;
  hoverChipTop = 0;
  hoverChipLeft = 0;
  
  // Theme definitions - using global THEMES from app.constants
  themes = THEMES;

  constructor(
    private breakpointObserver: BreakpointObserver,
    private authService: AuthService,
    private router: Router,
    private errorHandler: ErrorHandlerService,
    public permissionService: PermissionService
  ) {
    this.isHandset$ = this.breakpointObserver.observe(Breakpoints.Handset)
      .pipe(map(result => result.matches));
  }
  
  ngOnInit() {
    this.isSidebarCollapsed = true;
    
    this.breakpointObserver.observe([
      Breakpoints.Handset,
      Breakpoints.Tablet
    ]).subscribe(() => {
      this.isMobile = this.breakpointObserver.isMatched(Breakpoints.Handset);
      this.isTablet = this.breakpointObserver.isMatched(Breakpoints.Tablet);
      
      if (this.isMobile || this.isTablet || window.innerWidth <= 960) {
        this.isSidebarCollapsed = true;
      }
    });
    
    const savedTheme = localStorage.getItem('selectedTheme');
    if (savedTheme) {
      this.selectedTheme = savedTheme;
      this.applyTheme(savedTheme);
    }
  }
  
  ngOnDestroy(): void {
    this.onLeafLeave();
  }

  toggleSidebar() {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    this.onLeafLeave();
  }

  get isRailCollapsed(): boolean {
    return this.isSidebarCollapsed && !this.isMobileOrTablet();
  }

  onLeafEnter(label: string, event: Event): void {
    if (!this.isRailCollapsed) {
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hoverChipLabel = label;
    this.hoverChipTop = rect.top + rect.height / 2;
    this.hoverChipLeft = rect.right + 10;
  }

  onLeafLeave(): void {
    this.hoverChipLabel = null;
  }
  
  onSidenavClosed(): void {
    this.isHandset$.pipe(take(1)).subscribe(isHandset => {
      if (isHandset) {
        this.isSidebarCollapsed = true;
      }
    });
  }
  
  onMenuItemClick(): void {
    this.onLeafLeave();
    if (this.isMobileOrTablet()) {
      this.isSidebarCollapsed = true;
    }
  }
  
  isMobileOrTablet(): boolean {
    return window.innerWidth <= 960;
  }
  
  onThemeChange(theme: string) {
    this.applyTheme(theme);
    localStorage.setItem('selectedTheme', theme);
  }
  
  applyTheme(themeName: string) {
    if (!this.themes[themeName as keyof typeof this.themes]) {
      themeName = DEFAULT_THEME;
    }
    const theme = this.themes[themeName as keyof typeof this.themes];
    if (theme) {
      const root = document.documentElement;
      root.style.setProperty('--primary-color', theme.primary);
      root.style.setProperty('--primary-light', theme.primaryLight);
      root.style.setProperty('--primary-dark', theme.primaryDark);
      root.style.setProperty('--primary-rgb', this.hexToRgbComponents(theme.primary));
      root.style.setProperty('--primary-dark-rgb', this.hexToRgbComponents(theme.primaryDark));
      root.style.setProperty('--accent-color', theme.accent);
      root.style.setProperty('--accent-light', theme.accentLight);
      root.style.setProperty('--accent-dark', theme.accentDark);
      root.style.setProperty('--surface-color', theme.surface);
      root.style.setProperty('--soft-surface-color', theme.softSurface);
      root.style.setProperty('--success-color', theme.success);
      root.style.setProperty('--warning-color', theme.warning);
      root.style.setProperty('--error-color', theme.danger);
      root.style.setProperty('--info-color', theme.info);
    }
  }
  
  onLogout(): void {
    if (confirm('Are you sure you want to logout?')) {
      this.authService.logout().subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess('Logged out successfully');
          }
        },
        error: () => {
          this.errorHandler.showInfo('Logged out');
        }
      });
    }
  }
  
  onProfile(): void {
    void this.router.navigateByUrl('/profile');
  }
  
  onSettings(): void {
    this.router.navigate(['/settings']);
  }

  backToDashboard(): void {
    this.router.navigate(['/dashboard']);
  }
  
  getUserDisplayName(): string {
    const user = this.authService.currentUser();
    if (user) {
      return `${user.first_name} ${user.last_name}`;
    }
    return 'User';
  }
  
  getUserEmail(): string {
    const user = this.authService.currentUser();
    return user?.email || '';
  }
  
  getUserRole(): string {
    const user = this.authService.currentUser();
    return user?.role || '';
  }

  isSuperAdmin(): boolean {
    return this.authService.currentUser()?.role === 'SuperAdmin';
  }

  canViewAuditLogs(): boolean {
    const role = this.authService.currentUser()?.role;
    if (role === 'SuperAdmin' || role === 'BranchAdmin') {
      return true;
    }
    return this.permissionService.hasAnyPermission(['audit_logs.view', 'audit_logs.export']);
  }

  canViewPromotions(): boolean {
    const role = this.authService.currentUser()?.role;
    if (role === 'SuperAdmin' || role === 'BranchAdmin') {
      return true;
    }
    return this.permissionService.hasAnyPermission(['promotions.view', 'promotions.promote', 'students.promote']);
  }

  private hexToRgbComponents(hex: string): string {
    const normalized = hex.replace('#', '').trim();
    if (normalized.length !== 3 && normalized.length !== 6) {
      return '0, 137, 123';
    }
    const full =
      normalized.length === 3
        ? normalized.split('').map(ch => ch + ch).join('')
        : normalized;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    if ([r, g, b].some(n => Number.isNaN(n))) {
      return '0, 137, 123';
    }
    return `${r}, ${g}, ${b}`;
  }
}

