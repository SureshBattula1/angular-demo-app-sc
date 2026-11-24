import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import {
  TableConfig,
  PaginationEvent,
  SortEvent,
  SearchEvent
} from '../../../../shared/components/data-table/data-table.interface';
import { AdvancedSearchConfig } from '../../../../shared/components/advanced-search-sidebar/search-field.interface';
import { ImportService } from '../../services/import.service';
import { ImportHistory, ImportHistoryFilters } from '../../../../core/models/import.model';
import { BranchService } from '../../../branches/services/branch.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { ExportService } from '../../../../shared/services/export.service';
import { AuthService } from '../../../../core/services/auth.service';
import { RevertConfirmDialogComponent } from '../../components/revert-confirm-dialog/revert-confirm-dialog.component';

@Component({
  selector: 'app-import-history',
  standalone: true,
  imports: [CommonModule, MatDialogModule, DataTableComponent],
  template: `
    <app-data-table
      #dataTable
      [data]="history"
      [config]="tableConfig"
      [advancedSearchConfig]="advancedSearchConfig"
      [title]="'Data Imports'"
      [loading]="loading"
      (actionClicked)="onAction($event)"
      (rowClicked)="onRowClick($event)"
      (selectionChanged)="onSelectionChange($event)"
      (exportClicked)="onExport($event)"
      (paginationChanged)="onPaginationChange($event)"
      (sortChanged)="onSortChange($event)"
      (searchFieldChanged)="onSearchFieldChanged($event)"
      (advancedSearchChanged)="onAdvancedSearchChange($event)"
      (searchResetEvent)="onSearchReset()">
    </app-data-table>
  `,
  styles: [`:host { display: block; }`]
})
export class ImportHistoryComponent implements OnInit {
  @ViewChild('dataTable') dataTable!: DataTableComponent;

  loading = true;
  history: any[] = [];
  selectedBatches: any[] = [];
  currentFilters: ImportHistoryFilters & Record<string, unknown> = {};
  currentPage = 1;
  pageSize = 25;
  isSuperAdmin = false;

  tableConfig: TableConfig = {
    columns: [
      { key: 'batch_id', header: 'Batch ID', sortable: true, searchable: true, width: '180px' },
      { key: 'branch_name', header: 'Branch', sortable: true, searchable: true, width: '150px' },
      { key: 'entity_type_display', header: 'Entity', sortable: true, width: '110px' },
      { key: 'file_name', header: 'File Name', sortable: true, searchable: true },
      { key: 'total_rows', header: 'Total Rows', sortable: true, width: '110px', align: 'center' },
      { key: 'progress_display', header: 'Imported', sortable: false, width: '110px', align: 'center' },
      {
        key: 'status_badge',
        header: 'Status',
        type: 'badge',
        sortable: true,
        width: '140px',
        align: 'center',
        cellClass: (row: any) => this.getStatusBadgeClass(row.revert_approval_status === 'pending' ? 'revert_pending' : row.status)
      },
      { key: 'uploader_name', header: 'Uploaded By', sortable: true, width: '150px' },
      { key: 'created_at_display', header: 'Upload Date', sortable: true, width: '160px' }
    ],
    actions: [
      {
        icon: 'visibility',
        label: 'View Details',
        action: (row) => this.viewBatch(row.batch_id)
      },
      {
        icon: 'edit',
        label: 'Edit & Re-Commit',
        color: 'primary',
        action: (row) => this.editBatch(row),
        show: (row) => row.status === 'reverted' || row.status === 'validated' || row.status === 'uploaded'
      },
      {
        icon: 'replay',
        label: 'Revert Batch',
        color: 'warn',
        action: (row) => this.revertBatch(row),
        show: (row) => row.status === 'completed' && row.revert_approval_status !== 'pending'
      },
      {
        icon: 'check_circle',
        label: 'Approve Revert',
        color: 'primary',
        action: (row) => this.approveRevert(row),
        show: (row) => row.revert_approval_status === 'pending' && this.isSuperAdmin
      },
      {
        icon: 'cancel',
        label: 'Reject Revert',
        color: 'warn',
        action: (row) => this.rejectRevert(row),
        show: (row) => row.revert_approval_status === 'pending' && this.isSuperAdmin
      },
      {
        icon: 'file_download',
        label: 'Download Failed Rows',
        color: 'accent',
        action: (row) => this.downloadFailedRows(row),
        show: (row) => row.invalid_rows > 0
      }
    ],
    selectable: true,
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
    primaryButtonLabel: 'New Import',
    primaryButtonIcon: 'add'
  };

  advancedSearchConfig: AdvancedSearchConfig = {
    title: 'Advanced Import Search',
    width: '500px',
    showReset: true,
    showSaveSearch: false,
    fields: [
      {
        key: 'branch_id',
        label: 'Branch',
        type: 'select',
        placeholder: 'Select branch',
        icon: 'business',
        options: []
      },
      {
        key: 'entity_type',
        label: 'Entity Type',
        type: 'select',
        placeholder: 'Select entity',
        icon: 'category',
        options: [
          { value: 'student', label: 'Students' },
          { value: 'teacher', label: 'Teachers' }
        ]
      },
      {
        key: 'status',
        label: 'Import Status',
        type: 'select',
        placeholder: 'Select status',
        icon: 'info',
        options: [
          { value: 'completed', label: 'Completed' },
          { value: 'reverted', label: 'Reverted' },
          { value: 'validated', label: 'Validated (Draft)' },
          { value: 'uploaded', label: 'Uploaded' },
          { value: 'failed', label: 'Failed' },
          { value: 'cancelled', label: 'Cancelled' }
        ]
      },
      {
        key: 'date_from',
        label: 'From Date',
        type: 'date',
        placeholder: 'From date',
        icon: 'calendar_today'
      },
      {
        key: 'date_to',
        label: 'To Date',
        type: 'date',
        placeholder: 'To date',
        icon: 'event'
      }
    ]
  };

  constructor(
    private importService: ImportService,
    private branchService: BranchService,
    private authService: AuthService,
    private dialog: MatDialog,
    private router: Router,
    private errorHandler: ErrorHandlerService,
    private exportService: ExportService
  ) {}

  ngOnInit(): void {
    const user = this.authService.currentUser();
    this.isSuperAdmin = user?.role === 'SuperAdmin';
    this.loadBranchesForFilters();
    this.loadHistory();
  }

  private loadBranchesForFilters(): void {
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (response) => {
        const branchField = this.advancedSearchConfig.fields.find(f => f.key === 'branch_id');
        if (branchField) {
          branchField.options = (response.success && response.data)
            ? response.data.map((branch: any) => ({
                value: branch.id.toString(),
                label: `${branch.name} (${branch.code})`
              }))
            : [];
        }
      },
      error: (error) => {
        this.errorHandler.showError(error);
      }
    });
  }

  loadHistory(page = 1): void {
    this.loading = true;
    this.currentPage = page;

    this.importService.getHistory(page, this.pageSize, this.currentFilters).subscribe({
      next: (response) => {
        this.history = (response.data || []).map(item => this.transformRecord(item));
        if (response.meta) {
          this.tableConfig = {
            ...this.tableConfig,
            totalCount: response.meta.total
          };
        }
        this.loading = false;
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.loading = false;
      }
    });
  }

  transformRecord(record: ImportHistory): any {
    let statusDisplay = record.status ? record.status.charAt(0).toUpperCase() + record.status.slice(1) : '-';
    if (record.revert_approval_status === 'pending') {
      statusDisplay = 'Revert Pending Approval';
    }

    return {
      ...record,
      branch_name: record.branch ? record.branch.name : (record.branch_id ? `Branch #${record.branch_id}` : '-'),
      entity_type_display: record.entity_type ? (record.entity_type === 'teacher' ? 'Teachers' : 'Students') : '-',
      status_badge: statusDisplay,
      progress_display: `${record.imported_rows} / ${record.total_rows}`,
      uploader_name: record.uploader ? `${record.uploader.first_name} ${record.uploader.last_name}` : 'System',
      created_at_display: this.formatDate(record.created_at)
    };
  }

  getStatusBadgeClass(status?: string): string {
    switch (status?.toLowerCase()) {
      case 'revert_pending':
      case 'pending':
        return 'badge-warning';
      case 'completed':
        return 'badge-success';
      case 'reverted':
        return 'badge-secondary';
      case 'failed':
        return 'badge-danger';
      case 'validated':
      case 'uploaded':
        return 'badge-info';
      default:
        return 'badge-warning';
    }
  }

  onSearchFieldChanged(_event: { field: string; value: any }): void {
    // Search fields cascade if needed
  }

  onPaginationChange(event: PaginationEvent): void {
    this.pageSize = event.pageSize;
    this.currentFilters = {
      ...this.currentFilters,
      page: event.page + 1,
      per_page: event.pageSize
    };
    this.loadHistory(event.page + 1);
  }

  onSortChange(event: SortEvent): void {
    const columnMapping: Record<string, string> = {
      'batch_id': 'batch_id',
      'branch_name': 'branch_id',
      'entity_type_display': 'entity_type',
      'file_name': 'file_name',
      'total_rows': 'total_rows',
      'status_badge': 'status',
      'uploader_name': 'created_by',
      'created_at_display': 'created_at'
    };

    const sortColumn = columnMapping[event.field] || event.field;
    this.currentFilters = {
      ...this.currentFilters,
      sort_by: sortColumn,
      sort_direction: event.direction
    };
    this.loadHistory(1);
  }

  onAdvancedSearchChange(event: SearchEvent): void {
    this.currentFilters = {
      ...this.currentFilters,
      ...event.filters,
      search: event.query,
      page: 1
    };
    this.loadHistory(1);
  }

  onSearchReset(): void {
    this.currentFilters = {};
    this.loadHistory(1);
  }

  onAction(event: { action: string; row: any | null }): void {
    if (event.action === 'add') {
      this.router.navigate(['/imports']);
    }
  }

  onRowClick(row: any): void {
    if (row && row.batch_id) {
      this.viewBatch(row.batch_id);
    }
  }

  onSelectionChange(selected: any[]): void {
    this.selectedBatches = selected;
  }

  onExport(format: 'excel' | 'pdf' | 'csv'): void {
    if (!this.history || this.history.length === 0) {
      this.errorHandler.showInfo('No records to export');
      return;
    }

    this.errorHandler.showInfo(`Exporting as ${format.toUpperCase()}...`);

    const headers = ['Batch ID', 'Branch', 'Entity', 'File Name', 'Total Rows', 'Imported', 'Status', 'Uploaded By', 'Upload Date'];
    const rows = this.history.map(item => [
      item.batch_id,
      item.branch_name,
      item.entity_type_display,
      item.file_name,
      item.total_rows,
      item.progress_display,
      item.status_badge,
      item.uploader_name,
      item.created_at_display
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.map(val => `"${(val || '').toString().replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `import_history_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  viewBatch(batchId: string): void {
    this.router.navigate(['/imports/view', batchId]);
  }

  editBatch(record: any): void {
    const route = record.entity_type === 'teacher' ? '/imports/teachers' : '/imports/students';
    this.router.navigate([route], { queryParams: { batch_id: record.batch_id } });
  }

  revertBatch(record: any): void {
    const completedDate = record.import_completed_at ? new Date(record.import_completed_at) : new Date(record.created_at);
    const daysSinceCompleted = Math.max(0, Math.floor((new Date().getTime() - completedDate.getTime()) / (1000 * 60 * 60 * 24)));
    const isOver30Days = daysSinceCompleted > 30;

    const dialogRef = this.dialog.open(RevertConfirmDialogComponent, {
      width: '540px',
      disableClose: true,
      data: {
        batchId: record.batch_id,
        entityType: record.entity_type || 'student',
        totalRows: record.total_rows || 0,
        importedRows: record.imported_rows || 0,
        completedAt: record.import_completed_at || record.created_at,
        daysSinceCompleted,
        isOver30Days,
        isSuperAdmin: this.isSuperAdmin
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result || result.action === 'cancel') {
        return;
      }

      if (result.action === 'request_approval') {
        this.loading = true;
        this.importService.requestRevertApproval(record.batch_id, result.reason || '').subscribe({
          next: (res) => {
            this.errorHandler.showSuccess(res.message || 'Revert approval request submitted to Super Admin.');
            this.loadHistory(this.currentPage);
          },
          error: (err) => {
            this.loading = false;
            this.errorHandler.showError(err);
          }
        });
      } else if (result.action === 'revert') {
        this.loading = true;
        this.importService.revertImport(record.entity_type, record.batch_id).subscribe({
          next: (res) => {
            this.errorHandler.showSuccess(res.message || 'Batch successfully reverted back to staging');
            this.loadHistory(this.currentPage);
          },
          error: (err) => {
            this.loading = false;
            if (err?.error?.requires_approval) {
              this.errorHandler.showError(err.error.message);
            } else {
              this.errorHandler.showError(err);
            }
          }
        });
      }
    });
  }

  approveRevert(record: any): void {
    const remarks = prompt(`Approve revert for batch "${record.batch_id}"?\n\nEnter optional remarks (or leave empty):`);
    if (remarks === null) {
      return; // cancelled
    }

    this.loading = true;
    this.importService.approveRevertRequest(record.batch_id, remarks).subscribe({
      next: (res) => {
        this.errorHandler.showSuccess(res.message || 'Revert approved and executed successfully.');
        this.loadHistory(this.currentPage);
      },
      error: (err) => {
        this.loading = false;
        this.errorHandler.showError(err);
      }
    });
  }

  rejectRevert(record: any): void {
    const reason = prompt(`Reject revert request for batch "${record.batch_id}":\n\nPlease provide a rejection reason:`);
    if (!reason || reason.trim().length === 0) {
      if (reason !== null) {
        this.errorHandler.showError('Rejection reason is required.');
      }
      return;
    }

    this.loading = true;
    this.importService.rejectRevertRequest(record.batch_id, reason.trim()).subscribe({
      next: (res) => {
        this.errorHandler.showSuccess(res.message || 'Revert request rejected.');
        this.loadHistory(this.currentPage);
      },
      error: (err) => {
        this.loading = false;
        this.errorHandler.showError(err);
      }
    });
  }

  downloadFailedRows(record: any): void {
    this.importService.downloadFailedRows(record.entity_type, record.batch_id).subscribe({
      next: (blob) => {
        this.importService.downloadBlob(
          blob,
          `${record.entity_type}_import_failed_rows_${record.batch_id}.xlsx`
        );
        this.errorHandler.showSuccess('Invalid records downloaded successfully');
      },
      error: (error) => {
        this.errorHandler.showError(error);
      }
    });
  }

  formatDate(date: string): string {
    if (!date) return '-';
    return new Date(date).toLocaleString();
  }
}
