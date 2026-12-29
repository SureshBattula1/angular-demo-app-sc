import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { skip } from 'rxjs/operators';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { PaginationEvent, SearchEvent, TableConfig } from '../../../../shared/components/data-table/data-table.interface';
import { AdvancedSearchConfig } from '../../../../shared/components/advanced-search-sidebar/search-field.interface';
import { FeeService } from '../../services/fee.service';
import { FeeTypeService } from '../../services/fee-type.service';
import { BranchService } from '../../../branches/services/branch.service';
import { BranchService as BranchAccessService } from '../../../../core/services/branch.service';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { matchBranchOptionValue } from '../../../../core/utils/branch-selection.util';
import { toLocalDateParam } from '../../../../core/utils/local-date.util';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { ExportService } from '../../../../shared/services/export.service';
import { IndianCurrencyPipe } from '../../../../shared/pipes/indian-currency.pipe';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

type FeeReportTab = 'dues' | 'collection' | 'overdue' | 'aging-analysis';

@Component({
  selector: 'app-fee-reports',
  standalone: true,
  imports: [
    CommonModule,
    MaterialModule,
    DataTableComponent,
    IndianCurrencyPipe,
    MatButtonToggleModule
  ],
  templateUrl: './fee-reports.component.html',
  styleUrls: ['./fee-reports.component.scss']
})
export class FeeReportsComponent implements OnInit, OnDestroy {
  loading = false;
  activeReport: FeeReportTab = 'dues';
  branches: any[] = [];
  showBranchSelector = false;
  selectedBranch: string | number | '' = '';
  selectedGrade = '';
  rows: any[] = [];
  summary: Record<string, unknown> = {};
  agingBuckets: { key: string; count: number; amount: number }[] = [];
  private academicYearSub?: Subscription;
  private allRows: any[] = [];
  private appliedFilters: Record<string, unknown> = {};
  private searchQuery = '';
  private pageIndex = 0;
  private pageSize = 25;

  tableConfig: TableConfig = {
    columns: [],
    pagination: true,
    searchable: true,
    advancedSearch: true,
    exportable: true,
    showAddButton: false,
    responsive: true,
    serverSide: true,
    totalCount: 0,
    defaultPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100]
  };

  advancedSearchConfig: AdvancedSearchConfig = {
    title: 'Advanced Fee Report Search',
    width: '500px',
    showReset: true,
    showSaveSearch: false,
    fields: []
  };

  constructor(
    private feeService: FeeService,
    private feeTypeService: FeeTypeService,
    private branchService: BranchService,
    private branchAccess: BranchAccessService,
    private gradeService: GradeService,
    private sectionService: SectionService,
    private academicYearContext: AcademicYearContextService,
    private errorHandler: ErrorHandlerService,
    private exportService: ExportService
  ) {}

  get reportTitle(): string {
    if (this.activeReport === 'collection') {
      return 'Collection report';
    }
    if (this.activeReport === 'overdue') {
      return 'Overdue report';
    }
    if (this.activeReport === 'aging-analysis') {
      return 'Aging report';
    }
    return 'Fee dues report';
  }

  ngOnInit(): void {
    this.applyTableColumns();
    this.applySearchFields();
    this.loadBranches();
    this.loadFeeTypes();
    this.academicYearSub = this.academicYearContext.selectedYearId$.pipe(skip(1)).subscribe(() => this.loadReport());
  }

  ngOnDestroy(): void {
    this.academicYearSub?.unsubscribe();
  }

  selectReport(tab: FeeReportTab): void {
    this.activeReport = tab;
    this.pageIndex = 0;
    this.applyTableColumns();
    this.applySearchFields();
    this.loadReport();
  }

  onAdvancedSearchChange(event: SearchEvent): void {
    const nextFilters = this.normalizeFilters(event.filters || {});
    const sameFilters = JSON.stringify(nextFilters) === JSON.stringify(this.appliedFilters);
    this.searchQuery = (event.query || '').trim();
    this.pageIndex = 0;
    if (sameFilters) {
      this.publishRows();
      return;
    }
    this.appliedFilters = nextFilters;
    this.selectedBranch = (nextFilters['branch_id'] as string | number | undefined) ?? this.selectedBranch;
    this.selectedGrade = String(nextFilters['grade'] || '');
    this.loadReport();
  }

  onSearchFieldChanged(event: { field: string; value: any }): void {
    if (event.field === 'branch_id') {
      this.selectedBranch = event.value || (this.showBranchSelector ? '' : this.selectedBranch);
      this.selectedGrade = '';
      this.loadGrades();
      this.loadSections();
      this.loadFeeTypes();
    }

    if (event.field === 'grade') {
      this.selectedGrade = event.value ? String(event.value) : '';
      this.loadSections();
    }
  }

  onSearchReset(): void {
    this.appliedFilters = {};
    this.searchQuery = '';
    this.selectedGrade = '';
    if (this.showBranchSelector) {
      this.selectedBranch = '';
    }
    this.pageIndex = 0;
    this.loadGrades();
    this.loadSections();
    this.loadFeeTypes();
    this.loadReport();
  }

  onPaginationChange(event: PaginationEvent): void {
    this.pageIndex = event.page;
    this.pageSize = event.pageSize;
    this.publishRows();
  }

  loadBranches(): void {
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (response: any) => {
        this.branches = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        this.applyLockedBranchFilters();
      },
      error: () => this.applyLockedBranchFilters()
    });
  }

  loadReport(): void {
    this.loading = true;
    this.feeService.getFeeReport(this.activeReport, this.reportFilters()).subscribe({
      next: (response) => {
        const payload = response?.data || {};
        this.summary = payload.summary || {};
        this.agingBuckets = this.readAgingBuckets(payload);
        this.allRows = this.flattenRows(payload);
        this.pageIndex = 0;
        this.publishRows();
        this.loading = false;
      },
      error: (error) => {
        this.allRows = [];
        this.rows = [];
        this.summary = {};
        this.agingBuckets = [];
        this.tableConfig = { ...this.tableConfig, totalCount: 0 };
        this.errorHandler.showError(error);
        this.loading = false;
      }
    });
  }

  exportCurrentReport(format: 'excel' | 'pdf' | 'csv' | string = 'excel'): void {
    const exportFormat = format === 'pdf' || format === 'csv' ? format : 'excel';
    const endpoint = this.activeReport === 'dues'
      ? '/fee-dues/export'
      : `/fee-reports/${this.activeReport}/export`;
    this.exportService.export(
      { endpoint, filename: this.activeReport === 'dues' ? 'fee-dues' : `fee-${this.activeReport}` },
      { format: exportFormat, filters: this.reportFilters(), skipSelection: true }
    );
    this.errorHandler.showSuccess('Export started');
  }

  summaryValue(key: string): number {
    const value = this.summary[key];
    return typeof value === 'number' ? value : 0;
  }

  private applyLockedBranchFilters(): void {
    this.branchAccess.getAccessibleBranches().subscribe(response => {
      this.showBranchSelector = response?.can_select_branch === true;
      if (!this.showBranchSelector) {
        const locked = matchBranchOptionValue(
          (response?.user_branch_id as string | number | null | undefined) ?? this.branchAccess.getUserBranchId(),
          this.branches.map((branch: { id: string | number }) => ({ value: branch.id }))
        );
        if (locked !== null && locked !== undefined && locked !== '') {
          this.selectedBranch = locked as string | number;
        }
      }
      this.applySearchFields();
      this.loadGrades();
      this.loadSections();
      this.loadReport();
    });
  }

  private applySearchFields(): void {
    const fields: AdvancedSearchConfig['fields'] = [];
    if (this.showBranchSelector) {
      fields.push({
        key: 'branch_id',
        label: 'Branch',
        type: 'select',
        icon: 'business',
        options: this.branches.map((branch: { id: string | number; name: string }) => ({
          value: branch.id,
          label: branch.name
        }))
      });
    }
    fields.push(
      {
        key: 'grade',
        label: 'Class / Grade',
        type: 'select',
        icon: 'school',
        options: [],
        dependsOn: this.showBranchSelector ? 'branch_id' : undefined
      },
      {
        key: 'section',
        label: 'Section',
        type: 'select',
        icon: 'class',
        options: [],
        dependsOn: 'grade'
      },
      {
        key: 'fee_type',
        label: 'Fee Type',
        type: 'select',
        icon: 'category',
        options: []
      }
    );
    if (this.activeReport !== 'collection') {
      fields.push({
        key: 'status',
        label: 'Status',
        type: 'select',
        icon: 'info',
        options: [
          { value: 'Pending', label: 'Pending' },
          { value: 'PartiallyPaid', label: 'Partially Paid' },
          { value: 'Overdue', label: 'Overdue' },
          { value: 'Paid', label: 'Paid' }
        ]
      });
    }
    fields.push(
      {
        key: 'from_date',
        label: this.activeReport === 'collection' ? 'From Date' : 'Due From',
        type: 'date',
        icon: 'event'
      },
      {
        key: 'to_date',
        label: this.activeReport === 'collection' ? 'To Date' : 'Due To',
        type: 'date',
        icon: 'event'
      }
    );
    this.advancedSearchConfig = {
      ...this.advancedSearchConfig,
      fields
    };
    this.loadGrades();
    this.loadSections();
    this.loadFeeTypes();
  }

  private loadGrades(): void {
    const params = this.selectedBranch ? { branch_id: this.selectedBranch } : undefined;
    this.gradeService.getGrades(params).subscribe({
      next: (response) => {
        const options = (response.data || []).map((grade: any) => ({
          value: String(grade.value ?? grade.grade ?? grade.level ?? ''),
          label: grade.label ?? grade.name ?? `Grade ${grade.value ?? grade.grade ?? ''}`
        })).filter(grade => grade.value);
        this.setFieldOptions('grade', options);
      },
      error: () => this.setFieldOptions('grade', [])
    });
  }

  private loadSections(): void {
    const params: Record<string, unknown> = { per_page: 1000, is_active: true };
    if (this.selectedBranch) {
      params['branch_id'] = this.selectedBranch;
    }
    if (this.selectedGrade) {
      params['grade_level'] = this.selectedGrade;
    }
    this.sectionService.getSections(params).subscribe({
      next: (response: any) => {
        const rows = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        const names = Array.from(new Set(rows.map((section: any) => section.name).filter(Boolean)));
        this.setFieldOptions('section', names.map(name => ({ value: String(name), label: `Section ${name}` })));
      },
      error: () => this.setFieldOptions('section', [])
    });
  }

  private loadFeeTypes(): void {
    const params: Record<string, unknown> = { per_page: 200 };
    if (this.selectedBranch) {
      params['branch_id'] = this.selectedBranch;
    }
    this.feeTypeService.getFeeTypes(params).subscribe({
      next: (response: any) => {
        const rows = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        const names = Array.from(new Set(rows.map((feeType: any) => feeType.name).filter(Boolean)));
        this.setFieldOptions('fee_type', names.map(name => ({ value: String(name), label: String(name) })));
      },
      error: () => this.setFieldOptions('fee_type', [])
    });
  }

  private setFieldOptions(key: string, options: { value: string; label: string }[]): void {
    const field = this.advancedSearchConfig.fields.find(item => item.key === key);
    if (field) {
      field.options = options;
    }
  }

  private normalizeFilters(filters: Record<string, unknown>): Record<string, unknown> {
    const next: Record<string, unknown> = {};
    Object.keys(filters || {}).forEach(key => {
      const value = filters[key];
      if (value !== null && value !== undefined && value !== '') {
        next[key] = value;
      }
    });
    return next;
  }

  private reportFilters(): Record<string, unknown> {
    const filters: Record<string, unknown> = { ...this.appliedFilters };
    if (this.selectedBranch !== null && this.selectedBranch !== undefined && this.selectedBranch !== '') {
      filters['branch_id'] = this.selectedBranch;
    }
    if (this.activeReport === 'collection') {
      delete filters['status'];
    }
    const fromDate = toLocalDateParam(filters['from_date'] as string | Date | null | undefined);
    const toDate = toLocalDateParam(filters['to_date'] as string | Date | null | undefined);
    if (fromDate) {
      filters['from_date'] = fromDate;
    } else {
      delete filters['from_date'];
    }
    if (toDate) {
      filters['to_date'] = toDate;
    } else {
      delete filters['to_date'];
    }
    const academicYearId = this.academicYearContext.effectiveYearId();
    if (academicYearId != null) {
      filters['academic_year_id'] = academicYearId;
    }
    const academicYearName = this.academicYearContext.selectedYear?.name;
    if (academicYearName) {
      filters['academic_year'] = academicYearName;
    }
    return filters;
  }

  private publishRows(): void {
    const query = this.searchQuery.toLowerCase();
    const filtered = query
      ? this.allRows.filter(row => this.rowMatchesSearch(row, query))
      : this.allRows;
    const start = this.pageIndex * this.pageSize;
    this.rows = filtered.slice(start, start + this.pageSize);
    this.tableConfig = { ...this.tableConfig, totalCount: filtered.length };
  }

  private rowMatchesSearch(row: any, query: string): boolean {
    return ['student_name', 'fee_type', 'current_grade', 'section', 'status', 'payment_status', 'aging_bucket']
      .some(key => String(row?.[key] ?? '').toLowerCase().includes(query));
  }

  private applyTableColumns(): void {
    if (this.activeReport === 'collection') {
      this.tableConfig = {
        ...this.tableConfig,
        columns: [
          { key: 'student_name', header: 'Student', sortable: true },
          { key: 'fee_type', header: 'Fee type', sortable: true },
          { key: 'amount_paid', header: 'Collected', type: 'number', sortable: true, align: 'right' },
          { key: 'payment_date', header: 'Payment date', type: 'date', sortable: true },
          { key: 'payment_status', header: 'Status', type: 'badge', sortable: true }
        ]
      };
      return;
    }

    const columns = [
      { key: 'student_name', header: 'Student', sortable: true },
      { key: 'fee_type', header: 'Fee type', sortable: true },
      { key: 'current_grade', header: 'Grade', sortable: true },
      { key: 'section', header: 'Section', sortable: true },
      { key: 'balance_amount', header: 'Balance', type: 'number' as const, sortable: true, align: 'right' as const },
      { key: 'due_date', header: 'Due date', type: 'date' as const, sortable: true },
      { key: 'status', header: 'Status', type: 'badge' as const, sortable: true }
    ];
    if (this.activeReport === 'aging-analysis' || this.activeReport === 'overdue') {
      columns.splice(6, 0, { key: 'aging_bucket', header: 'Aging', sortable: true });
    }
    this.tableConfig = { ...this.tableConfig, columns };
  }

  private flattenRows(payload: any): any[] {
    const records = Array.isArray(payload?.data) ? payload.data : [];
    return records.map((row: any) => ({
      ...row,
      student_name: this.studentName(row),
      fee_type: row.fee_type || row.fee_structure?.fee_type || row.feeStructure?.fee_type || 'General Fee',
      current_grade: row.current_grade || row.student?.grade || '—',
      section: row.student?.section || row.section || '—',
      aging_bucket: row.aging_bucket || this.bucketFromDays(row.overdue_days, row.due_date)
    }));
  }

  private bucketFromDays(days: unknown, dueDate?: unknown): string {
    let value = typeof days === 'number' ? days : parseFloat(String(days ?? 0)) || 0;
    if (dueDate) {
      const due = new Date(String(dueDate));
      if (!Number.isNaN(due.getTime())) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        due.setHours(0, 0, 0, 0);
        value = Math.max(0, Math.round((today.getTime() - due.getTime()) / 86400000));
      }
    } else {
      value = Math.abs(value);
    }
    if (value <= 30) return '0-30';
    if (value <= 60) return '31-60';
    if (value <= 90) return '61-90';
    return '90+';
  }

  private studentName(row: any): string {
    const user = row?.student?.user || row?.student;
    const name = `${user?.first_name || ''} ${user?.last_name || ''}`.trim();
    return name || row?.student_name || row?.student?.name || '—';
  }

  private readAgingBuckets(payload: any): { key: string; count: number; amount: number }[] {
    const source = payload?.aging_analysis;
    if (source && typeof source === 'object') {
      return Object.keys(source).map(key => ({
        key,
        count: source[key]?.count || 0,
        amount: source[key]?.amount || 0
      }));
    }
    const byType = payload?.aging_by_fee_type;
    if (!byType || typeof byType !== 'object') {
      return [];
    }
    const totals: Record<string, { count: number; amount: number }> = {
      '0-30': { count: 0, amount: 0 },
      '31-60': { count: 0, amount: 0 },
      '61-90': { count: 0, amount: 0 },
      '90+': { count: 0, amount: 0 }
    };
    Object.values(byType).forEach((buckets: any) => {
      Object.keys(totals).forEach(key => {
        totals[key].count += buckets?.[key]?.count || 0;
        totals[key].amount += buckets?.[key]?.amount || 0;
      });
    });
    return Object.keys(totals).map(key => ({ key, ...totals[key] }));
  }
}
