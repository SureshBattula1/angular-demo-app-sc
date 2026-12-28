import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { CompanySchoolService } from '../../../services/school.service';
import { BranchPermissionAccess, BranchPermissionItem } from '../../../../core/models/school.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { isUnusedSchoolModule } from '../../../../core/config/unused-school-modules';

@Component({
  selector: 'app-company-permission-view',
  standalone: true,
  imports: [CommonModule, RouterModule, MaterialModule],
  templateUrl: './permission-view.component.html',
  styleUrls: ['./permission-view.component.scss']
})
export class PermissionViewComponent implements OnInit {
  access: BranchPermissionAccess | null = null;
  isLoading = false;
  schoolId = '';
  branchId = '';
  permissionsByModule: Record<string, BranchPermissionItem[]> = {};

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
    const enabled = (this.access?.permissions || []).filter(permission => permission.enabled);
    enabled.forEach(permission => {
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

  getEnabledCount(): number {
    return (this.access?.permissions || []).filter(permission => permission.enabled).length;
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

  goBack(): void {
    this.router.navigate(['/company-portal/permissions']);
  }

  editAccess(): void {
    this.router.navigate(['/company-portal/permissions', this.schoolId, this.branchId, 'edit']);
  }
}
