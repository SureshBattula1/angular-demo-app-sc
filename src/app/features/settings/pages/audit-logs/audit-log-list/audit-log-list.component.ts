import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MaterialModule } from '../../../../../shared/modules/material/material.module';
import {
  AuditLogService,
  AuditLogItem,
  AuditLogFilterOptions
} from '../../../services/audit-log.service';
import { BranchService } from '../../../../branches/services/branch.service';
import { AcademicYearService, AcademicYear } from '../../../services/academic-year.service';
import { ErrorHandlerService } from '../../../../../core/services/error-handler.service';

export interface DiffRow {
  field: string;
  label: string;
  oldVal: string;
  newVal: string;
  mode: 'created' | 'updated' | 'deleted';
}

export interface AuditLogViewRow extends AuditLogItem {
  inline_diffs: DiffRow[];
  extra_diff_count: number;
}

@Component({
  selector: 'app-audit-log-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './audit-log-list.component.html',
  styleUrls: ['./audit-log-list.component.scss']
})
export class AuditLogListComponent implements OnInit {
  loading = false;
  loadingDetail = false;
  exporting = false;
  showMoreFilters = false;
  private filterMetadataLoaded = false;

  logs: AuditLogViewRow[] = [];

  filterOptions: AuditLogFilterOptions = {
    modules: [],
    actions: [],
    roles: [],
    actors: []
  };

  branches: any[] = [];
  academicYears: AcademicYear[] = [];

  // Active filters
  quickPreset: 'all' | 'created' | 'updated' | 'deleted' | 'auth' | 'critical' = 'all';
  searchQuery = '';
  selectedModule = '';
  selectedCategory = '';
  readonly actorCategories = [
    { id: 'admin', label: 'Admin' },
    { id: 'teacher', label: 'Teacher' },
    { id: 'staff', label: 'Staff' },
    { id: 'students_parents', label: 'Students & Parents' },
    { id: 'driver', label: 'Driver' },
    { id: 'others', label: 'Others' },
  ];
  selectedAction = '';
  selectedSeverity = '';
  selectedBranchId: string | number | '' = '';
  selectedAcademicYearId: string | number | '' = '';
  selectedUserId: string | number | '' = '';
  executedBySearch = '';
  auditableTypeFilter = '';
  auditableIdFilter = '';
  fromDate: Date | null = null;
  toDate: Date | null = null;

  // Pagination
  currentPage = 1;
  perPage = 25;
  totalRecords = 0;

  // Slide-Over Inspector Drawer
  selectedLog: AuditLogItem | null = null;
  activeDrawerTab: 'diff' | 'timeline' = 'diff';
  diffSearchTerm = '';
  diffRows: DiffRow[] = [];

  constructor(
    private auditService: AuditLogService,
    private branchService: BranchService,
    private academicYearService: AcademicYearService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.applyDefaultDateRange();
    this.loadFilterMetadata();
    this.refreshAll();
  }

  /** Default: today only; user can widen via From / To pickers. */
  applyDefaultDateRange(): void {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    this.fromDate = new Date(today);
    this.toDate = new Date(today);
  }

  isDefaultDateRange(): boolean {
    if (!this.fromDate || !this.toDate) {
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sameCalendarDay = (a: Date, b: Date): boolean =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    return sameCalendarDay(this.fromDate, today) && sameCalendarDay(this.toDate, today);
  }

  refreshAll(): void {
    this.loadLogs();
  }

  ensureSecondaryFilterData(): void {
    if (this.filterMetadataLoaded) {
      return;
    }
    this.filterMetadataLoaded = true;
    this.loadBranches();
    this.loadAcademicYears();
  }

  loadFilterMetadata(): void {
    this.auditService.getFilterOptions().subscribe({
      next: res => {
        if (res.success && res.data) {
          this.filterOptions = res.data;
          this.syncExecutedBySearchFromSelection();
        }
      },
      error: () => {}
    });
  }

  loadBranches(): void {
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (res: any) => {
        this.branches = Array.isArray(res) ? res : (res?.data || []);
      },
      error: () => {}
    });
  }

  loadAcademicYears(): void {
    this.academicYearService.getList({ include_past: 1, per_page: 100 }).subscribe({
      next: (res: any) => {
        this.academicYears = res?.data || [];
      },
      error: () => {}
    });
  }

  buildQueryParams(includePagination = true): Record<string, any> {
    const params: Record<string, any> = {};

    if (includePagination) {
      params['page'] = this.currentPage;
      params['per_page'] = this.perPage;
    }

    if (this.searchQuery.trim()) {
      params['search'] = this.searchQuery.trim();
    }
    if (this.selectedModule) {
      params['module'] = this.selectedModule;
    }
    if (this.selectedCategory) {
      params['actor_category'] = this.selectedCategory;
    }
    if (this.selectedAction) {
      params['action'] = this.selectedAction;
    }
    if (this.selectedSeverity) {
      params['severity'] = this.selectedSeverity;
    }
    if (this.selectedBranchId !== '') {
      params['branch_id'] = this.selectedBranchId;
    }
    if (this.selectedAcademicYearId !== '') {
      params['academic_year_id'] = this.selectedAcademicYearId;
    }
    if (this.selectedUserId !== '') {
      params['user_id'] = this.selectedUserId;
    }
    if (this.auditableTypeFilter) {
      params['auditable_type'] = this.auditableTypeFilter;
    }
    if (this.auditableIdFilter) {
      params['auditable_id'] = this.auditableIdFilter;
    }
    if (this.fromDate) {
      params['from_date'] = this.formatDate(this.fromDate);
    }
    if (this.toDate) {
      params['to_date'] = this.formatDate(this.toDate);
    }

    return params;
  }

  loadLogs(): void {
    this.loading = true;
    this.auditService.getList(this.buildQueryParams(true)).subscribe({
      next: (res: any) => {
        this.loading = false;
        if (res.success) {
          const raw: AuditLogItem[] = res.data || [];
          this.logs = raw.map(item => {
            const allDiffs = this.computeDiffRows(item);
            return {
              ...item,
              inline_diffs: allDiffs.slice(0, 2),
              extra_diff_count: Math.max(0, allDiffs.length - 2)
            };
          });
          this.totalRecords = res.meta?.total ?? this.logs.length;
        }
      },
      error: err => {
        this.loading = false;
        this.errorHandler.showError(err);
      }
    });
  }

  applyQuickPreset(preset: 'all' | 'created' | 'updated' | 'deleted' | 'auth' | 'critical'): void {
    this.quickPreset = preset;
    this.selectedAction = '';
    this.selectedModule = '';
    this.selectedSeverity = '';

    if (preset === 'created') {
      this.selectedAction = 'created';
    } else if (preset === 'updated') {
      this.selectedAction = 'updated';
    } else if (preset === 'deleted') {
      this.selectedAction = 'deleted';
    } else if (preset === 'auth') {
      this.selectedModule = 'auth';
    } else if (preset === 'critical') {
      this.selectedSeverity = 'critical';
    }

    this.currentPage = 1;
    this.refreshAll();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.refreshAll();
  }

  hasActiveFilters(): boolean {
    return !!(
      this.searchQuery.trim() ||
      this.selectedCategory ||
      this.selectedModule ||
      this.selectedAction ||
      this.selectedSeverity ||
      this.selectedBranchId !== '' ||
      this.selectedAcademicYearId !== '' ||
      this.selectedUserId !== '' ||
      this.auditableTypeFilter ||
      this.auditableIdFilter ||
      (!this.isDefaultDateRange() && (this.fromDate || this.toDate)) ||
      this.quickPreset !== 'all'
    );
  }

  activeFilterCount(): number {
    let count = 0;
    if (this.selectedBranchId !== '') count++;
    if (this.selectedAcademicYearId !== '') count++;
    if (this.selectedUserId !== '') count++;
    if (this.selectedSeverity) count++;
    if (!this.isDefaultDateRange()) {
      if (this.fromDate) count++;
      if (this.toDate) count++;
    }
    return count;
  }

  resetFilters(): void {
    this.quickPreset = 'all';
    this.searchQuery = '';
    this.selectedCategory = '';
    this.selectedModule = '';
    this.selectedAction = '';
    this.selectedSeverity = '';
    this.selectedBranchId = '';
    this.selectedAcademicYearId = '';
    this.selectedUserId = '';
    this.executedBySearch = '';
    this.auditableTypeFilter = '';
    this.auditableIdFilter = '';
    this.applyDefaultDateRange();
    this.currentPage = 1;
    this.refreshAll();
  }

  onPageChange(event: { pageIndex: number; pageSize: number }): void {
    this.currentPage = event.pageIndex + 1;
    this.perPage = event.pageSize;
    this.loadLogs();
  }

  inspectLog(item: AuditLogItem): void {
    this.selectedLog = item;
    this.diffSearchTerm = '';
    this.diffRows = this.computeDiffRows(item);
    this.activeDrawerTab = 'diff';
    this.loadingDetail = true;

    this.auditService.getById(item.id).subscribe({
      next: res => {
        this.loadingDetail = false;
        if (res.success && res.data) {
          this.selectedLog = res.data;
          this.diffRows = this.computeDiffRows(res.data);
        }
      },
      error: () => {
        this.loadingDetail = false;
      }
    });
  }

  closeInspector(): void {
    this.selectedLog = null;
    this.diffRows = [];
  }

  filteredDrawerDiffRows(): DiffRow[] {
    const q = this.diffSearchTerm.trim().toLowerCase();
    if (!q) {
      return this.diffRows;
    }
    return this.diffRows.filter(
      r =>
        r.label.toLowerCase().includes(q) ||
        r.field.toLowerCase().includes(q) ||
        r.oldVal.toLowerCase().includes(q) ||
        r.newVal.toLowerCase().includes(q)
    );
  }

  filterByEntity(log: AuditLogItem, event?: Event): void {
    event?.stopPropagation();
    if (!log.auditable_type || !log.auditable_id) return;
    this.auditableTypeFilter = log.auditable_type;
    this.auditableIdFilter = String(log.auditable_id);
    this.closeInspector();
    this.currentPage = 1;
    this.refreshAll();
  }

  filterByActor(log: AuditLogItem, event?: Event): void {
    event?.stopPropagation();
    if (!log.user_id) return;
    this.selectedUserId = log.user_id;
    this.syncExecutedBySearchFromSelection();
    this.closeInspector();
    this.currentPage = 1;
    this.refreshAll();
  }

  get filteredExecutedByActors(): AuditLogFilterOptions['actors'] {
    const q = this.executedBySearch.trim().toLowerCase();
    const actors = this.filterOptions.actors || [];
    if (!q) {
      return actors.slice(0, 40);
    }
    return actors
      .filter(actor => {
        const name = (actor.user_name || '').toLowerCase();
        const role = (actor.user_role || '').toLowerCase();
        const id = String(actor.user_id);
        return name.includes(q) || role.includes(q) || id.includes(q);
      })
      .slice(0, 80);
  }

  onExecutedBySelected(event: MatAutocompleteSelectedEvent): void {
    const value = event.option.value;
    if (value === null || value === '' || value === undefined) {
      this.selectedUserId = '';
      this.executedBySearch = '';
    } else {
      this.selectedUserId = value;
      const actor = this.findActorByUserId(value);
      this.executedBySearch = actor ? this.formatActorLabel(actor) : String(value);
    }
    this.onFilterChange();
  }

  onExecutedBySearchChange(): void {
    if (!this.executedBySearch.trim()) {
      if (this.selectedUserId !== '') {
        this.selectedUserId = '';
        this.onFilterChange();
      }
      return;
    }

    const selected = this.findActorByUserId(this.selectedUserId);
    if (selected && this.executedBySearch.trim() === this.formatActorLabel(selected)) {
      return;
    }

    if (this.selectedUserId !== '') {
      this.selectedUserId = '';
      this.onFilterChange();
    }
  }

  clearExecutedByFilter(): void {
    this.executedBySearch = '';
    this.selectedUserId = '';
    this.onFilterChange();
  }

  formatActorLabel(actor: AuditLogFilterOptions['actors'][number]): string {
    return `${actor.user_name || ('User #' + actor.user_id)} (${actor.user_role})`;
  }

  private findActorByUserId(userId: string | number | ''): AuditLogFilterOptions['actors'][number] | undefined {
    if (userId === '') {
      return undefined;
    }
    return this.filterOptions.actors.find(actor => String(actor.user_id) === String(userId));
  }

  private syncExecutedBySearchFromSelection(): void {
    const actor = this.findActorByUserId(this.selectedUserId);
    this.executedBySearch = actor ? this.formatActorLabel(actor) : '';
  }

  clearEntityFilter(): void {
    this.auditableTypeFilter = '';
    this.auditableIdFilter = '';
    this.currentPage = 1;
    this.refreshAll();
  }

  exportCsv(): void {
    this.exporting = true;
    this.auditService.exportCsv(this.buildQueryParams(false)).subscribe({
      next: blob => {
        this.exporting = false;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.errorHandler.showSuccess('Audit logs exported to CSV');
      },
      error: err => {
        this.exporting = false;
        this.errorHandler.showError(err);
      }
    });
  }

  computeDiffRows(log: AuditLogItem): DiffRow[] {
    const oldObj = log.old_values || {};
    const newObj = log.new_values || {};
    const isCreated = log.action === 'created' || (!log.old_values && !!log.new_values);
    const isDeleted = log.action === 'deleted' || (!!log.old_values && !log.new_values);
    const mode: 'created' | 'updated' | 'deleted' = isCreated ? 'created' : (isDeleted ? 'deleted' : 'updated');

    const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));

    return keys.map(field => ({
      field,
      label: this.formatFieldLabel(field),
      oldVal: this.formatValue(oldObj[field]),
      newVal: this.formatValue(newObj[field]),
      mode
    }));
  }

  formatFieldLabel(field: string): string {
    return (field || '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }

  formatValue(val: any): string {
    if (val === null || val === undefined || val === '') {
      return '—';
    }
    if (typeof val === 'boolean') {
      return val ? 'Yes' : 'No';
    }
    if (typeof val === 'object') {
      if (Array.isArray(val)) {
        return val.map(item => this.formatValue(item)).join(', ');
      }
      return Object.entries(val)
        .map(([key, item]) => `${this.formatFieldLabel(key)}: ${this.formatValue(item)}`)
        .join(', ');
    }
    const str = String(val);
    return str.length > 80 ? str.slice(0, 80) + '…' : str;
  }

  formatModuleLabel(mod: string): string {
    return (mod || 'system').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  actorCategoryLabel(role?: string | null): string {
    const value = (role || '').toLowerCase();
    if (['superadmin', 'branchadmin', 'admin', 'companyadmin'].includes(value)) {
      return 'Admin';
    }
    if (value === 'teacher') {
      return 'Teacher';
    }
    if (['staff', 'accountant', 'librarian'].includes(value)) {
      return 'Staff';
    }
    if (value === 'student' || value === 'parent') {
      return 'Students & Parents';
    }
    if (value === 'driver') {
      return 'Driver';
    }
    return 'Others';
  }

  formatActionLabel(action: string): string {
    return (action || 'executed').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  getActorInitials(name?: string | null): string {
    const parts = (name || 'System').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'SY';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  getRowTone(item: AuditLogItem): string {
    if (item.severity === 'critical') {
      return 'critical';
    }
    switch (item.action) {
      case 'created':
      case 'restored':
      case 'approved':
        return 'created';
      case 'deleted':
      case 'reverted':
      case 'rejected':
      case 'login_failed':
        return 'deleted';
      case 'login':
      case 'logout':
        return 'auth';
      default:
        return 'updated';
    }
  }

  truncateChip(val: string, max = 22): string {
    if (!val || val === '—') {
      return val || '—';
    }
    return val.length > max ? val.slice(0, max) + '…' : val;
  }

  getActionPillClass(action: string): string {
    switch (action) {
      case 'created':
      case 'restored':
      case 'approved':
        return 'act-pill act-created';
      case 'updated':
      case 'promoted':
      case 'bulk_action':
        return 'act-pill act-updated';
      case 'deleted':
      case 'reverted':
      case 'rejected':
      case 'login_failed':
        return 'act-pill act-deleted';
      case 'login':
      case 'logout':
        return 'act-pill act-auth';
      default:
        return 'act-pill act-default';
    }
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
