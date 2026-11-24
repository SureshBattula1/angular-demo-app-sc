import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import {
  TableConfig,
  PaginationEvent,
  SortEvent,
  SearchEvent
} from '../../../../shared/components/data-table/data-table.interface';
import { AdvancedSearchConfig } from '../../../../shared/components/advanced-search-sidebar/search-field.interface';
import { PromotionService, PromotionBatch } from '../../services/promotion.service';
import { BranchService } from '../../../branches/services/branch.service';
import { AcademicYearService } from '../../../settings/services/academic-year.service';
import { ExportService } from '../../../../shared/services/export.service';
import { RevertPromotionDialogComponent } from '../../components/revert-promotion-dialog/revert-promotion-dialog.component';

@Component({
  selector: 'app-promotion-history',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatSnackBarModule, DataTableComponent],
  template: `
    <app-data-table
      #dataTable
      [data]="history"
      [config]="tableConfig"
      [advancedSearchConfig]="advancedSearchConfig"
      [title]="'Promotion Batches'"
      [loading]="loading"
      (actionClicked)="onAction($event)"
      (rowClicked)="onRowClick($event)"
      (selectionChanged)="onSelectionChange($event)"
      (exportClicked)="onExport($event)"
      (paginationChanged)="onPaginationChange($event)"
      (sortChanged)="onSortChange($event)"
      (searchFieldChanged)="onSearchFieldChanged($event)"
      (advancedSearchChanged)="onAdvancedSearchChange($event)"
      (searchResetEvent)="onSearchReset()"
      (primaryButtonClicked)="onNewPromotion()">
    </app-data-table>
  `,
  styles: [`:host { display: block; padding: 16px; }`]
})
export class PromotionHistoryComponent implements OnInit {
  @ViewChild('dataTable') dataTable!: DataTableComponent;

  loading = true;
  history: any[] = [];
  currentFilters: any = {};
  currentPage = 1;
  pageSize = 25;

  tableConfig: TableConfig = {
    columns: [
      { key: 'batch_id', header: 'Batch ID', sortable: true, searchable: true, width: '180px' },
      { key: 'branch_name', header: 'Branch', sortable: true, width: '150px' },
      { key: 'from_class_display', header: 'From Class', sortable: true, width: '160px' },
      { key: 'to_class_display', header: 'Target Class', sortable: true, width: '160px' },
      { key: 'total_students', header: 'Total', sortable: true, width: '80px', align: 'center' },
      { key: 'promoted_count', header: 'Promoted', sortable: true, width: '90px', align: 'center' },
      { key: 'retained_count', header: 'Retained', sortable: true, width: '90px', align: 'center' },
      { key: 'fees_display', header: 'Carried Fees', sortable: true, width: '130px' },
      {
        key: 'status_badge',
        header: 'Status',
        type: 'badge',
        sortable: true,
        width: '130px',
        align: 'center',
        cellClass: (row: any) => this.getStatusBadgeClass(row.status)
      },
      { key: 'executor_name', header: 'Executed By', sortable: true, width: '140px' },
      { key: 'created_at_display', header: 'Date', sortable: true, width: '150px' }
    ],
    actions: [
      {
        icon: 'visibility',
        label: 'View Details',
        action: (row) => this.viewBatch(row.batch_id)
      },
      {
        icon: 'replay',
        label: 'Revert Batch',
        color: 'warn',
        action: (row) => this.openRevertDialog(row),
        show: (row) => row.status === 'completed' || row.status === 'partially_reverted'
      }
    ],
    selectable: false,
    pagination: true,
    searchable: true,
    advancedSearch: true,
    exportable: true,
    responsive: true,
    serverSide: true,
    totalCount: 0,
    pageSizeOptions: [10, 25, 50, 100],
    defaultPageSize: 25,
    showAddButton: true,
    primaryButtonLabel: 'New Promotion',
    primaryButtonIcon: 'forward'
  };

  advancedSearchConfig: AdvancedSearchConfig = {
    title: 'Advanced Promotion Search',
    width: '450px',
    showReset: true,
    showSaveSearch: false,
    fields: [
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'completed', label: 'Completed' },
          { value: 'partially_reverted', label: 'Partially Reverted' },
          { value: 'reverted', label: 'Reverted' }
        ]
      },
      {
        key: 'from_grade',
        label: 'From Grade',
        type: 'text',
        placeholder: 'e.g. Grade 1'
      },
      {
        key: 'to_grade',
        label: 'Target Grade',
        type: 'text',
        placeholder: 'e.g. Grade 2'
      }
    ]
  };

  constructor(
    private promotionService: PromotionService,
    private branchService: BranchService,
    private academicYearService: AcademicYearService,
    private exportService: ExportService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadBranchesForSearch();
    this.loadBatches();
  }

  loadBranchesForSearch(): void {
    this.branchService.getBranches().subscribe({
      next: (branches: any) => {
        const list = Array.isArray(branches) ? branches : (branches?.data || []);
        if (list.length > 0) {
          const branchField = {
            key: 'branch_id',
            label: 'Branch',
            type: 'select' as const,
            options: list.map((b: any) => ({ value: b.id, label: `${b.name} (${b.code})` }))
          };
          this.advancedSearchConfig.fields.unshift(branchField);
        }
      }
    });
  }

  loadBatches(): void {
    this.loading = true;
    const params = {
      page: this.currentPage,
      per_page: this.pageSize,
      ...this.currentFilters
    };

    this.promotionService.getPromotionBatches(params).subscribe({
      next: (res: any) => {
        const data = res.data || [];
        const pagination = res.pagination || {};

        this.history = data.map((b: PromotionBatch) => ({
          ...b,
          branch_name: b.branch?.name || 'All Branches',
          from_class_display: `${b.from_grade}${b.from_section ? ' (' + b.from_section + ')' : ''}`,
          to_class_display: `${b.to_grade}${b.to_section ? ' (' + b.to_section + ')' : ''}`,
          fees_display: `₹${Number(b.total_fees_carried_forward || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
          status_badge: this.formatStatus(b.status),
          executor_name: b.executor ? `${b.executor.first_name} ${b.executor.last_name}` : 'Admin',
          created_at_display: new Date(b.created_at).toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })
        }));

        this.tableConfig.totalCount = pagination.total || this.history.length;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.snackBar.open('Failed to load promotion batches', 'Close', { duration: 3000 });
      }
    });
  }

  formatStatus(status: string): string {
    switch (status) {
      case 'completed': return 'Completed';
      case 'partially_reverted': return 'Partially Reverted';
      case 'reverted': return 'Reverted';
      default: return status;
    }
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'completed': return 'badge-success';
      case 'partially_reverted': return 'badge-warning';
      case 'reverted': return 'badge-danger';
      default: return 'badge-secondary';
    }
  }

  viewBatch(batchId: string): void {
    this.router.navigate(['/promotions/view', batchId]);
  }

  openRevertDialog(batch: any): void {
    const dialogRef = this.dialog.open(RevertPromotionDialogComponent, {
      width: '560px',
      data: {
        batchId: batch.batch_id,
        fromGrade: batch.from_grade,
        toGrade: batch.to_grade,
        fromAcademicYear: batch.from_academic_year?.name,
        toAcademicYear: batch.to_academic_year?.name,
        totalStudents: batch.promoted_count,
        totalFeesCarried: batch.total_fees_carried_forward,
        isSingleStudent: false
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result && result.confirmed) {
        this.executeRevert(batch.batch_id, result.reason);
      }
    });
  }

  executeRevert(batchId: string, reason: string): void {
    this.loading = true;
    this.promotionService.revertPromotionBatch(batchId, { reason }).subscribe({
      next: (res: any) => {
        this.snackBar.open(res.message || 'Batch reverted successfully', 'Dismiss', { duration: 4000 });
        this.loadBatches();
      },
      error: (err) => {
        this.loading = false;
        this.snackBar.open(err.error?.message || 'Failed to revert batch', 'Close', { duration: 4000 });
      }
    });
  }

  onAction(event: any): void {
    if (event.action && typeof event.action.action === 'function') {
      event.action.action(event.row);
    }
  }

  onRowClick(row: any): void {
    this.viewBatch(row.batch_id);
  }

  onSelectionChange(_selected: any[]): void {}

  onNewPromotion(): void {
    this.router.navigate(['/promotions/promote']);
  }

  onPaginationChange(event: PaginationEvent): void {
    this.currentPage = event.page;
    this.pageSize = event.pageSize;
    this.loadBatches();
  }

  onSortChange(event: SortEvent): void {
    this.currentFilters.sort_by = event.field;
    this.currentFilters.sort_dir = event.direction || 'desc';
    this.loadBatches();
  }

  onSearchFieldChanged(event: { field: string; value: any }): void {
    if (event.field) {
      this.currentFilters[event.field] = event.value;
      this.currentPage = 1;
      this.loadBatches();
    }
  }

  onAdvancedSearchChange(event: SearchEvent): void {
    if (event.filters) {
      this.currentFilters = { ...this.currentFilters, ...event.filters };
    }
    if (event.query) {
      this.currentFilters.search = event.query;
    }
    this.currentPage = 1;
    this.loadBatches();
  }

  onSearchReset(): void {
    this.currentFilters = {};
    this.currentPage = 1;
    this.loadBatches();
  }

  onExport(_format: 'excel' | 'csv' | 'pdf'): void {
    if (this.history.length === 0) {
      this.snackBar.open('No data to export', 'Close', { duration: 2000 });
      return;
    }

    const headers = ['Batch ID', 'Branch', 'From Class', 'Target Class', 'Total Students', 'Promoted', 'Retained', 'Carried Fees', 'Status', 'Executed By', 'Date'];
    const rows = this.history.map(b => [
      b.batch_id,
      b.branch_name,
      b.from_class_display,
      b.to_class_display,
      b.total_students,
      b.promoted_count,
      b.retained_count,
      b.fees_display,
      b.status_badge,
      b.executor_name,
      b.created_at_display
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.map(val => `"${(val || '').toString().replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `promotion_batches_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
