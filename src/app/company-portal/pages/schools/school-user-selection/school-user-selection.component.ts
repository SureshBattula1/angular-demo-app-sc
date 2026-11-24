import { Component, OnInit, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { CompanySchoolService } from '../../../services/school.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { ImpersonationService } from '../../../services/impersonation.service';
import { Router } from '@angular/router';
import { User } from '../../../../core/models/user.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ApiService } from '../../../../core/services/api.service';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { AppLoaderComponent } from '../../../../shared/components/app-loader/app-loader.component';
import { GlobalLoadingService } from '../../../../core/services/global-loading.service';
import { inject } from '@angular/core';

export interface SchoolUserSelectionData {
  schoolId: string | number;
  schoolName: string;
}

@Component({
  selector: 'app-school-user-selection',
  standalone: true,
  imports: [CommonModule, MaterialModule, MatDialogModule, ReactiveFormsModule, AppLoaderComponent],
  templateUrl: './school-user-selection.component.html',
  styleUrl: './school-user-selection.component.scss'
})
export class SchoolUserSelectionComponent implements OnInit {
  protected readonly globalLoading = inject(GlobalLoadingService);
  users: User[] = [];
  filteredUsers: User[] = [];
  allUsers: User[] = []; // Store all users for client-side filtering
  loading = false;
  selectedUser: User | null = null;
  impersonating = false;

  // Search and filter controls
  searchControl = new FormControl('');
  roleFilterControl = new FormControl('');
  statusFilterControl = new FormControl('');
  schoolStatus = '';

  statusFilterOptions = [
    { value: '', label: 'All statuses' },
    { value: 'active', label: 'Active' },
    { value: 'deactivated', label: 'Deactivated' }
  ];

  // Available roles
  availableRoles: { value: string; label: string }[] = [
    { value: '', label: 'All Roles' },
    { value: 'Admin', label: 'Admin' },
    { value: 'SuperAdmin', label: 'Super Admin' },
    { value: 'Teacher', label: 'Teacher' },
    { value: 'Staff', label: 'Staff' }
  ];

  constructor(
    public dialogRef: MatDialogRef<SchoolUserSelectionComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SchoolUserSelectionData,
    private schoolService: CompanySchoolService,
    private impersonationService: ImpersonationService,
    private errorHandler: ErrorHandlerService,
    private router: Router,
    private authService: AuthService,
    private apiService: ApiService
  ) { }

  ngOnInit(): void {
    this.loadUsers();
    this.setupFilters();
  }

  setupFilters(): void {
    // Search filter with debounce
    this.searchControl.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged()
    ).subscribe(() => {
      this.applyFilters();
    });

    // Role filter
    this.roleFilterControl.valueChanges.subscribe(() => {
      this.applyFilters();
    });

    this.statusFilterControl.valueChanges.subscribe(() => {
      this.applyFilters();
    });
  }

  applyFilters(): void {
    let filtered = [...this.allUsers];

    // Apply role filter
    const selectedRole = this.roleFilterControl.value;
    if (selectedRole) {
      filtered = filtered.filter(user => user.role === selectedRole);
    }

    const statusFilter = this.statusFilterControl.value;
    if (statusFilter === 'active') {
      filtered = filtered.filter(user => !this.isDeactivated(user));
    } else if (statusFilter === 'deactivated') {
      filtered = filtered.filter(user => this.isDeactivated(user));
    }

    // Apply search filter
    const searchQuery = this.searchControl.value?.toLowerCase().trim() || '';
    if (searchQuery) {
      filtered = filtered.filter(user => {
        const fullName = (user.full_name || `${user.first_name} ${user.last_name}`).toLowerCase();
        const email = (user.email || '').toLowerCase();
        const role = (user.role || '').toLowerCase();
        const branchName = (user.branch?.name || '').toLowerCase();

        return fullName.includes(searchQuery) ||
          email.includes(searchQuery) ||
          role.includes(searchQuery) ||
          branchName.includes(searchQuery);
      });
    }

    this.filteredUsers = filtered;
  }

  loadUsers(): void {
    this.loading = true;
    this.schoolService.getSchoolUsers(this.data.schoolId).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.schoolStatus = (response as { school_status?: string }).school_status || '';
          this.allUsers = response.data;
          this.filteredUsers = response.data;
          this.users = response.data; // Keep for backward compatibility
        } else {
          this.allUsers = [];
          this.filteredUsers = [];
          this.users = [];
        }
        this.loading = false;
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.loading = false;
        this.allUsers = [];
        this.filteredUsers = [];
        this.users = [];
      }
    });
  }

  selectUser(user: User): void {
    this.selectedUser = user;
    this.impersonateUser(user);
  }

  impersonateUser(user: User): void {
    this.impersonating = true;

    this.impersonationService.startImpersonation(user.id, `Accessing school: ${this.data.schoolName}`).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          // Store impersonation token
          const impersonationToken = response.data.impersonation_token;
          const impersonatedUserData = response.data.impersonated_user;

          if (impersonationToken) {
            // Store company portal token before switching
            const companyPortalToken = localStorage.getItem('company_portal_token');
            if (companyPortalToken) {
              localStorage.setItem('company_portal_token_backup', companyPortalToken);
            }

            // Drop the previous school session so SuperAdmin does not inherit
            // stale company-portal or other-role permissions (blank dashboard).
            this.clearSchoolAppSession();

            // Store impersonation token
            localStorage.setItem('impersonation_token', impersonationToken);

            // Set flag to indicate we're in impersonation mode
            localStorage.setItem('is_impersonating', 'true');

            // Switch to school auth context - set token first
            localStorage.setItem('auth_token', impersonationToken);

            const fallbackUser: User = {
              id: impersonatedUserData?.id ?? user.id,
              first_name: impersonatedUserData?.first_name ?? user.first_name,
              last_name: impersonatedUserData?.last_name ?? user.last_name,
              email: impersonatedUserData?.email ?? user.email,
              role: (impersonatedUserData?.role ?? user.role) as User['role'],
              branch_id: impersonatedUserData?.branch_id || user.branch_id,
              branch: impersonatedUserData?.branch || user.branch,
              is_active: impersonatedUserData?.is_active !== undefined ? impersonatedUserData.is_active : true,
              full_name: impersonatedUserData?.full_name || `${impersonatedUserData?.first_name || user.first_name} ${impersonatedUserData?.last_name || user.last_name}`
            };

            this.storeImpersonatedUser(fallbackUser);
            localStorage.removeItem('company_portal_user');

            // Always refresh /me with the impersonation token so SuperAdmin
            // permissions and user_type are present before the school app boots.
            this.apiService.get<User>('/me').subscribe({
              next: (userResponse) => {
                if (userResponse.success && userResponse.data) {
                  this.storeImpersonatedUser(userResponse.data);
                }
                window.location.replace('/dashboard');
              },
              error: (userError) => {
                console.error('Failed to fetch impersonated user:', userError);
                window.location.replace('/dashboard');
              }
            });
          } else {
            this.errorHandler.showError('Failed to get impersonation token');
            this.impersonating = false;
          }
        } else {
          this.errorHandler.showError(response.message || 'Failed to start impersonation');
          this.impersonating = false;
        }
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.impersonating = false;
      }
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  getRoleIcon(role?: string): string {
    switch (role) {
      case 'Admin':
        return 'admin_panel_settings';
      case 'SuperAdmin':
        return 'supervisor_account';
      case 'Teacher':
        return 'person';
      case 'Staff':
        return 'badge';
      default:
        return 'account_circle';
    }
  }

  getRoleColor(role?: string): string {
    switch (role) {
      case 'Admin':
        return 'primary';
      case 'SuperAdmin':
        return 'accent';
      case 'Teacher':
        return 'primary';
      case 'Staff':
        return '';
      default:
        return '';
    }
  }

  isBranchAdmin(user: User): boolean {
    return user.role === 'Admin' || user.role === 'BranchAdmin';
  }

  isDeactivated(user: User): boolean {
    if (user.is_deactivated) {
      return true;
    }
    if (user.is_active === false) {
      return true;
    }
    if (['Inactive', 'Suspended'].includes(this.schoolStatus)) {
      return true;
    }
    const branch = user.branch;
    if (branch && (branch.is_active === false || ['Inactive', 'Closed'].includes(branch.status))) {
      return true;
    }
    return false;
  }

  private clearSchoolAppSession(): void {
    localStorage.removeItem('user_permissions');
    localStorage.removeItem('user_modules');
    localStorage.removeItem('accessible_branches');
    localStorage.removeItem('current_user');
    localStorage.removeItem('selected_academic_year_id');
    localStorage.removeItem('selected_academic_year_snapshot');
    localStorage.removeItem('academic_years_list_cache');
  }

  private storeImpersonatedUser(user: User): void {
    localStorage.setItem('current_user', JSON.stringify(user));
    const slugs = Array.isArray((user as any).permissions) ? (user as any).permissions : [];
    if (slugs.length && slugs.every((item: unknown) => typeof item === 'string')) {
      localStorage.setItem('user_permissions', JSON.stringify(slugs));
    }
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.roleFilterControl.setValue('');
    this.statusFilterControl.setValue('');
    this.applyFilters();
  }
}

