import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { TableConfig, SearchEvent } from '../../../../shared/components/data-table/data-table.interface';
import { AdvancedSearchConfig } from '../../../../shared/components/advanced-search-sidebar/search-field.interface';
import { CompanySchoolService } from '../../../services/school.service';
import { BranchPermissionRow } from '../../../../core/models/school.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { TableDownloadService } from '../../../../shared/services/table-download.service';

@Component({
  selector: 'app-company-permission-list',
  standalone: true,
  imports: [CommonModule, DataTableComponent],
  template: `
    <app-data-table
      #dataTable
      [data]="rows"
      [config]="tableConfig"
      [advancedSearchConfig]="advancedSearchConfig"
      [title]="'Permissions'"
      [loading]="loading"
      (actionClicked)="onAction($event)"
      (rowClicked)="onRowClick($event)"
      (advancedSearchChanged)="onAdvancedSearchChange($event)"
      (exportClicked)="onExport($event)">
    </app-data-table>
  `,
  styles: [`:host { display: block; }`]
})
export class PermissionListComponent implements OnInit {
  @ViewChild('dataTable') dataTable!: DataTableComponent;

  loading = false;
  rows: BranchPermissionRow[] = [];
  allRows: BranchPermissionRow[] = [];

  tableConfig: TableConfig = {
    columns: [
      { key: 'campus_name', header: 'Campus', sortable: true, searchable: true },
      { key: 'branch_name', header: 'Branch', sortable: true, searchable: true },
      { key: 'branch_code', header: 'Branch Code', sortable: true, searchable: true, width: '140px' },
      { key: 'company_name', header: 'Company', sortable: true, searchable: true, width: '160px' },
      { key: 'enabled_count', header: 'Enabled', sortable: true, type: 'number', align: 'center', width: '110px' },
      { key: 'disabled_count', header: 'Disabled', sortable: true, type: 'number', align: 'center', width: '110px' },
      { key: 'total_count', header: 'Total', sortable: true, type: 'number', align: 'center', width: '100px' }
    ],
    actions: [
      {
        label: 'View',
        icon: 'visibility',
        action: (row: BranchPermissionRow) => this.viewRow(row),
        color: 'primary'
      },
      {
        label: 'Edit',
        icon: 'edit',
        action: (row: BranchPermissionRow) => this.editRow(row),
        color: 'info'
      }
    ],
    showAddButton: false,
    pagination: true,
    defaultPageSize: 10,
    pageSizeOptions: [5, 10, 25, 50, 100],
    searchable: true,
    advancedSearch: true,
    filterable: true,
    exportable: true,
    selectable: true,
    responsive: true
  };

  advancedSearchConfig: AdvancedSearchConfig = {
    title: 'Advanced Permission Search',
    width: '400px',
    showReset: true,
    showSaveSearch: false,
    fields: [
      { key: 'campus_name', label: 'Campus', type: 'text', placeholder: 'Enter campus name', icon: 'school' },
      { key: 'branch_name', label: 'Branch', type: 'text', placeholder: 'Enter branch name', icon: 'business' },
      { key: 'branch_code', label: 'Branch Code', type: 'text', placeholder: 'Enter branch code', icon: 'qr_code' },
      { key: 'company_name', label: 'Company', type: 'text', placeholder: 'Enter company name', icon: 'apartment' }
    ]
  };

  constructor(
    private schoolService: CompanySchoolService,
    private router: Router,
    private errorHandler: ErrorHandlerService,
    private tableDownload: TableDownloadService
  ) {}

  ngOnInit(): void {
    this.loadRows();
  }

  loadRows(): void {
    this.loading = true;
    this.schoolService.getBranchPermissionRows().subscribe({
      next: (response) => {
        this.allRows = response.data || [];
        this.rows = [...this.allRows];
        this.tableConfig = { ...this.tableConfig, totalCount: this.rows.length };
        this.loading = false;
      },
      error: (error) => {
        this.errorHandler.handleError(error);
        this.loading = false;
      }
    });
  }

  onAdvancedSearchChange(event: SearchEvent): void {
    const filters = event.filters || {};
    this.rows = this.allRows.filter(row => {
      return Object.entries(filters).every(([key, value]) => {
        if (value === null || value === undefined || value === '') {
          return true;
        }
        const current = String((row as any)[key] ?? '').toLowerCase();
        return current.includes(String(value).toLowerCase());
      });
    });
    this.tableConfig = { ...this.tableConfig, totalCount: this.rows.length };
  }

  onAction(_event: { action: string, row: BranchPermissionRow }): void {}

  onRowClick(row: BranchPermissionRow): void {
    this.viewRow(row);
  }

  onExport(format: 'excel' | 'pdf' | 'csv'): void {
    this.tableDownload.download(this.rows, this.tableConfig.columns, format, 'campus-permissions');
  }

  viewRow(row: BranchPermissionRow): void {
    this.router.navigate(['/company-portal/permissions', row.school_id, row.branch_id]);
  }

  editRow(row: BranchPermissionRow): void {
    this.router.navigate(['/company-portal/permissions', row.school_id, row.branch_id, 'edit']);
  }
}
