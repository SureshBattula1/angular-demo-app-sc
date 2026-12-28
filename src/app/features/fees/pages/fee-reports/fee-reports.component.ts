import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { skip } from 'rxjs/operators';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { TableConfig } from '../../../../shared/components/data-table/data-table.interface';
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
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

type FeeReportTab = 'dues' | 'collection' | 'overdue' | 'aging-analysis';

@Component({
  selector: 'app-fee-reports',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MaterialModule,
    DataTableComponent,
    IndianCurrencyPipe,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonToggleModule
  ],
  templateUrl: './fee-reports.component.html',
  styleUrls: ['./fee-reports.component.scss']
})
export class FeeReportsComponent implements OnInit, OnDestroy {
  loading = false;
  activeReport: FeeReportTab = 'dues';
  branches: any[] = [];
  grades: { value: string; label: string }[] = [];
  sections: { value: string; label: string }[] = [];
  feeTypes: string[] = [];
  showBranchSelector = false;
  selectedBranch: string | number | '' = '';
  selectedGrade = '';
  selectedSection = '';
  selectedFeeType = '';
  selectedStatus = '';
  fromDateControl = new FormControl<Date | null>(null);
  toDateControl = new FormControl<Date | null>(null);
  rows: any[] = [];
  summary: Record<string, unknown> = {};
  agingBuckets: { key: string; count: number; amount: number }[] = [];
  private academicYearSub?: Subscription;

  tableConfig: TableConfig = {
    columns: [],
    pagination: true,
    searchable: true,
    exportable: true,
    showAddButton: false,
    responsive: true,
    defaultPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100]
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
    this.loadBranches();
    this.loadFeeTypes();
    this.academicYearSub = this.academicYearContext.selectedYearId$.pipe(skip(1)).subscribe(() => this.loadReport());
  }

  ngOnDestroy(): void {
    this.academicYearSub?.unsubscribe();
  }

  selectReport(tab: FeeReportTab): void {
    this.activeReport = tab;
    this.applyTableColumns();
    this.loadReport();
  }

  onBranchChange(): void {
    this.selectedGrade = '';
    this.selectedSection = '';
    this.loadGrades();
    this.loadSections();
    this.loadFeeTypes();
    this.loadReport();
  }

  onGradeChange(): void {
    this.selectedSection = '';
    this.loadSections();
    this.loadReport();
  }

  onFilterChange(): void {
    this.loadReport();
  }

  onDateRangeChange(): void {
    this.loadReport();
  }

  resetFilters(): void {
    this.selectedGrade = '';
    this.selectedSection = '';
    this.selectedFeeType = '';
    this.selectedStatus = '';
    this.fromDateControl.setValue(null);
    this.toDateControl.setValue(null);
    if (this.showBranchSelector) {
      this.selectedBranch = '';
    }
    this.loadGrades();
    this.loadSections();
    this.loadFeeTypes();
    this.loadReport();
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
        this.rows = this.flattenRows(payload);
        this.loading = false;
      },
      error: (error) => {
        this.rows = [];
        this.summary = {};
        this.agingBuckets = [];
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
      this.loadGrades();
      this.loadSections();
      this.loadReport();
    });
  }

  private loadGrades(): void {
    const params = this.selectedBranch ? { branch_id: this.selectedBranch } : undefined;
    this.gradeService.getGrades(params).subscribe({
      next: (response) => {
        this.grades = (response.data || []).map((grade: any) => ({
          value: String(grade.value ?? grade.grade ?? grade.level ?? ''),
          label: grade.label ?? grade.name ?? `Grade ${grade.value ?? grade.grade ?? ''}`
        })).filter(grade => grade.value);
      },
      error: () => {
        this.grades = [];
      }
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
        this.sections = names.map(name => ({ value: String(name), label: `Section ${name}` }));
      },
      error: () => {
        this.sections = [];
      }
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
        this.feeTypes = Array.from(new Set(rows.map((feeType: any) => feeType.name).filter(Boolean)));
      },
      error: () => {
        this.feeTypes = [];
      }
    });
  }

  private reportFilters(): Record<string, unknown> {
    const filters: Record<string, unknown> = {};
    if (this.selectedBranch !== null && this.selectedBranch !== undefined && this.selectedBranch !== '') {
      filters['branch_id'] = this.selectedBranch;
    }
    if (this.selectedGrade) {
      filters['grade'] = this.selectedGrade;
    }
    if (this.selectedSection) {
      filters['section'] = this.selectedSection;
    }
    if (this.selectedFeeType) {
      filters['fee_type'] = this.selectedFeeType;
    }
    if (this.selectedStatus && this.activeReport !== 'collection') {
      filters['status'] = this.selectedStatus;
    }
    const fromDate = toLocalDateParam(this.fromDateControl.value);
    const toDate = toLocalDateParam(this.toDateControl.value);
    if (fromDate) {
      filters['from_date'] = fromDate;
    }
    if (toDate) {
      filters['to_date'] = toDate;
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
