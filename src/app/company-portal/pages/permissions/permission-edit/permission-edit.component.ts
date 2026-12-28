import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { CompanySchoolService } from '../../../services/school.service';
import { BranchPermissionAccess, BranchPermissionItem } from '../../../../core/models/school.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { isUnusedSchoolModule } from '../../../../core/config/unused-school-modules';

@Component({
  selector: 'app-company-permission-edit',
  standalone: true,
  imports: [CommonModule, RouterModule, MaterialModule, FormsModule],
  templateUrl: './permission-edit.component.html',
  styleUrls: ['./permission-edit.component.scss']
})
export class PermissionEditComponent implements OnInit {
  access: BranchPermissionAccess | null = null;
  isLoading = false;
  isSubmitting = false;
  schoolId = '';
  branchId = '';
  permissionsByModule: Record<string, BranchPermissionItem[]> = {};
  selectedSlugs: string[] = [];
  permissionSearchQuery = '';

  constructor(
    private schoolService: CompanySchoolService,
    private route: ActivatedRoute,
    private router: Router,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.schoolId = this.route.snapshot.paramMap.get('schoolId') || '';
    this.branchId = this.route.snapshot.paramMap.get('branchId') || '';
    this.loadAccess();
  }

  loadAccess(): void {
    if (!this.schoolId || !this.branchId) {
      return;
    }
    this.isLoading = true;
    this.schoolService.getBranchPermissions(this.schoolId, this.branchId).subscribe({
      next: (response) => {
        this.access = response.data || null;
        this.selectedSlugs = (this.access?.permissions || [])
          .filter(permission => permission.enabled)
          .map(permission => permission.slug);
        this.groupPermissionsByModule();
        this.isLoading = false;
      },
      error: (error) => {
        this.errorHandler.handleError(error);
        this.isLoading = false;
        this.router.navigate(['/company-portal/permissions']);
      }
    });
  }

  groupPermissionsByModule(): void {
    this.permissionsByModule = {};
    (this.access?.permissions || []).forEach(permission => {
      // Invoice module is unused in the current school app. Fees and Accounts cover finance.
      if (isUnusedSchoolModule(permission.module) || isUnusedSchoolModule(permission.module_name)) {
        return;
      }
      const moduleKey = permission.module || 'general';
      if (!this.permissionsByModule[moduleKey]) {
        this.permissionsByModule[moduleKey] = [];
      }
      this.permissionsByModule[moduleKey].push(permission);
    });
  }

  getModules(): string[] {
    return Object.keys(this.permissionsByModule).sort();
  }

  getFilteredModules(): string[] {
    const modules = this.getModules();
    if (!this.permissionSearchQuery || !this.permissionSearchQuery.trim()) {
      return modules;
    }
    const query = this.permissionSearchQuery.toLowerCase().trim();
    return modules.filter(moduleKey => {
      const moduleName = this.getModuleDisplayName(moduleKey).toLowerCase();
      if (moduleName.includes(query) || moduleKey.toLowerCase().includes(query)) {
        return true;
      }
      return (this.permissionsByModule[moduleKey] || []).some(permission => this.matchesPermissionSearch(permission, query));
    });
  }

  getFilteredPermissions(moduleKey: string): BranchPermissionItem[] {
    const permissions = this.permissionsByModule[moduleKey] || [];
    if (!this.permissionSearchQuery || !this.permissionSearchQuery.trim()) {
      return permissions;
    }
    const query = this.permissionSearchQuery.toLowerCase().trim();
    const moduleName = this.getModuleDisplayName(moduleKey).toLowerCase();
    if (moduleName.includes(query) || moduleKey.toLowerCase().includes(query)) {
      return permissions;
    }
    return permissions.filter(permission => this.matchesPermissionSearch(permission, query));
  }

  getFilteredTotalCount(): number {
    return this.getFilteredModules().reduce((count, moduleKey) => count + this.getFilteredPermissions(moduleKey).length, 0);
  }

  getSelectedCountInModule(moduleKey: string): number {
    return (this.permissionsByModule[moduleKey] || []).filter(permission => this.isPermissionSelected(permission.slug)).length;
  }

  getModuleDisplayName(moduleKey: string): string {
    const named = (this.access?.permissions || []).find(permission => permission.module === moduleKey)?.module_name;
    if (named) {
      return named;
    }
    if (!moduleKey) {
      return 'General';
    }
    return moduleKey
      .split(/[_-]/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  getModuleIcon(moduleKey: string): string {
    const named = (this.access?.permissions || []).find(permission => permission.module === moduleKey)?.module_icon;
    return named || 'folder_special';
  }

  isPermissionSelected(slug: string): boolean {
    return this.selectedSlugs.includes(slug);
  }

  togglePermission(slug: string): void {
    const index = this.selectedSlugs.indexOf(slug);
    if (index > -1) {
      this.selectedSlugs.splice(index, 1);
    } else {
      this.selectedSlugs.push(slug);
    }
  }

  areAllModulePermissionsSelected(moduleKey: string): boolean {
    const permissions = this.permissionsByModule[moduleKey] || [];
    return permissions.length > 0 && permissions.every(permission => this.isPermissionSelected(permission.slug));
  }

  selectAllInModule(moduleKey: string): void {
    const permissions = this.permissionsByModule[moduleKey] || [];
    if (this.areAllModulePermissionsSelected(moduleKey)) {
      permissions.forEach(permission => {
        const index = this.selectedSlugs.indexOf(permission.slug);
        if (index > -1) {
          this.selectedSlugs.splice(index, 1);
        }
      });
      return;
    }
    permissions.forEach(permission => {
      if (!this.isPermissionSelected(permission.slug)) {
        this.selectedSlugs.push(permission.slug);
      }
    });
  }

  selectAllFiltered(): void {
    this.getFilteredModules().forEach(moduleKey => {
      this.getFilteredPermissions(moduleKey).forEach(permission => {
        if (!this.isPermissionSelected(permission.slug)) {
          this.selectedSlugs.push(permission.slug);
        }
      });
    });
  }

  deselectAllFiltered(): void {
    this.getFilteredModules().forEach(moduleKey => {
      this.getFilteredPermissions(moduleKey).forEach(permission => {
        const index = this.selectedSlugs.indexOf(permission.slug);
        if (index > -1) {
          this.selectedSlugs.splice(index, 1);
        }
      });
    });
  }

  clearPermissionSearch(): void {
    this.permissionSearchQuery = '';
  }

  onCancel(): void {
    this.router.navigate(['/company-portal/permissions', this.schoolId, this.branchId]);
  }

  onSubmit(): void {
    if (!this.access) {
      return;
    }
    this.isSubmitting = true;
    const payload = (this.access.permissions || []).reduce((flags, permission) => {
      flags[permission.slug] = this.isPermissionSelected(permission.slug);
      return flags;
    }, {} as Record<string, boolean>);

    this.schoolService.updateBranchPermissions(this.schoolId, this.branchId, payload).subscribe({
      next: (response) => {
        this.isSubmitting = false;
        if (response.success) {
          this.errorHandler.showSuccess('Branch permissions updated');
          this.router.navigate(['/company-portal/permissions', this.schoolId, this.branchId]);
        }
      },
      error: (error) => {
        this.isSubmitting = false;
        this.errorHandler.handleError(error);
      }
    });
  }

  private matchesPermissionSearch(permission: BranchPermissionItem, query: string): boolean {
    const name = (permission.name || '').toLowerCase();
    const slug = (permission.slug || '').toLowerCase();
    const action = (permission.action || '').toLowerCase();
    const description = (permission.description || '').toLowerCase();
    return name.includes(query) || slug.includes(query) || action.includes(query) || description.includes(query);
  }
}
