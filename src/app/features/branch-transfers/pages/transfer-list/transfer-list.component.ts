import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { TableConfig } from '../../../../shared/components/data-table/data-table.interface';
import { BranchTransfer, BranchTransferService } from '../../services/branch-transfer.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { BranchService } from '../../../branches/services/branch.service';
import { BranchService as BranchAccessService } from '../../../../core/services/branch.service';
import { matchBranchOptionValue } from '../../../../core/utils/branch-selection.util';

@Component({
  selector: 'app-transfer-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, DataTableComponent],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Branch Transfers</h1>
        <div class="header-actions">
          <mat-form-field appearance="outline" class="branch-filter" *ngIf="showBranchSelector">
            <mat-label>Campus</mat-label>
            <mat-select [(ngModel)]="selectedBranch" (selectionChange)="onBranchChange()">
              <mat-option value="">All Branches</mat-option>
              <mat-option *ngFor="let branch of branches" [value]="branch.id">{{ branch.name }}</mat-option>
            </mat-select>
          </mat-form-field>
          <button mat-stroked-button (click)="router.navigate(['/branch-transfers/statistics'])">Statistics</button>
          <button mat-raised-button color="primary" (click)="router.navigate(['/branch-transfers/create'])">
            <mat-icon>add</mat-icon>
            New Transfer
          </button>
        </div>
      </div>
      <app-data-table
        [data]="rows"
        [config]="tableConfig"
        [title]="'Transfer Requests'"
        [loading]="loading"
        (actionClicked)="onAction($event)">
      </app-data-table>
    </div>
  `,
  styles: [`
    .page-container { padding: 24px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; gap: 12px; flex-wrap: wrap; }
    .header-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .branch-filter { min-width: 220px; }
  `]
})
export class TransferListComponent implements OnInit {
  loading = false;
  rows: any[] = [];
  branches: any[] = [];
  showBranchSelector = false;
  selectedBranch: string | number | '' = '';
  tableConfig: TableConfig = {
    columns: [
      { key: 'person_name', header: 'Person', sortable: true },
      { key: 'transfer_type', header: 'Type', sortable: true },
      { key: 'from_branch_name', header: 'From', sortable: true },
      { key: 'to_branch_name', header: 'To', sortable: true },
      { key: 'transfer_date', header: 'Date', type: 'date', sortable: true },
      { key: 'status', header: 'Status', type: 'badge', sortable: true }
    ],
    actions: [
      { icon: 'visibility', label: 'View', action: (row) => this.router.navigate(['/branch-transfers/view', row.id]) }
    ],
    pagination: true,
    searchable: true,
    responsive: true
  };

  constructor(
    public router: Router,
    private transferService: BranchTransferService,
    private errorHandler: ErrorHandlerService,
    private branchService: BranchService,
    private branchAccess: BranchAccessService
  ) {}

  ngOnInit(): void {
    this.loadBranches();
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

  onBranchChange(): void {
    this.loadTransfers();
  }

  loadTransfers(): void {
    this.loading = true;
    const params: Record<string, unknown> = { per_page: 100 };
    if (this.selectedBranch !== null && this.selectedBranch !== undefined && this.selectedBranch !== '') {
      params['branch_id'] = this.selectedBranch;
    }
    this.transferService.getTransfers(params).subscribe({
      next: (response) => {
        const payload: any = response.data;
        const items: BranchTransfer[] = Array.isArray(payload) ? payload : (payload?.data || []);
        const scoped = this.selectedBranch !== null && this.selectedBranch !== undefined && this.selectedBranch !== ''
          ? items.filter(item =>
              String(item.from_branch_id) === String(this.selectedBranch) ||
              String(item.to_branch_id) === String(this.selectedBranch)
            )
          : items;
        this.rows = scoped.map((item) => ({
          ...item,
          person_name: `${item.user?.first_name || ''} ${item.user?.last_name || ''}`.trim() || item.user?.email || '—',
          from_branch_name: item.from_branch?.name || item.fromBranch?.name || item.from_branch_id,
          to_branch_name: item.to_branch?.name || item.toBranch?.name || item.to_branch_id
        }));
        this.loading = false;
      },
      error: () => {
        this.errorHandler.showError('Failed to load transfers');
        this.loading = false;
      }
    });
  }

  onAction(event: any): void {
    if (event.action === 'add') {
      this.router.navigate(['/branch-transfers/create']);
    }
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
      this.loadTransfers();
    });
  }
}
