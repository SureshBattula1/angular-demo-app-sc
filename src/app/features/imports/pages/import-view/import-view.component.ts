import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { ImportService } from '../../services/import.service';
import { moduleBasePath } from '../../../../core/utils/settings-module-path.util';
import { ImportHistory, ImportRecord } from '../../../../core/models/import.model';
import { AuthService } from '../../../../core/services/auth.service';
import { RevertConfirmDialogComponent } from '../../components/revert-confirm-dialog/revert-confirm-dialog.component';
import { RevertRemarksDialogComponent } from '../../components/revert-remarks-dialog/revert-remarks-dialog.component';

@Component({
  selector: 'app-import-view',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    MatTableModule,
    MatPaginatorModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatDialogModule
  ],
  templateUrl: './import-view.component.html',
  styleUrls: ['./import-view.component.scss']
})
export class ImportViewComponent implements OnInit {
  batchId = '';
  batch?: ImportHistory;
  loading = true;
  isSuperAdmin = false;

  // Actions state
  isReverting = false;

  // Records preview state
  previewRecords: ImportRecord[] = [];
  loadingPreview = false;
  previewCurrentPage = 1;
  previewPageSize = 25;
  totalPreviewRecords = 0;
  statusFilter: 'all' | 'valid' | 'invalid' = 'all';
  displayedPreviewColumns = ['row_number', 'name', 'identifier', 'contact', 'context', 'status', 'errors', 'actions'];

  // Inline edit state
  editingRecord: any = null;
  editForm!: FormGroup;
  isSavingRecord = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private importService: ImportService,
    private authService: AuthService,
    private dialog: MatDialog,
    private fb: FormBuilder,
    private snackBar: MatSnackBar
  ) {
    this.initEditForm();
  }

  ngOnInit(): void {
    const user = this.authService.currentUser();
    this.isSuperAdmin = user?.role === 'SuperAdmin';
    this.batchId = this.route.snapshot.paramMap.get('batchId') || '';
    if (this.batchId) {
      this.loadBatchDetails();
    } else {
      this.snackBar.open('Invalid Batch ID', 'Close', { duration: 3000 });
      this.onBack();
    }
  }

  initEditForm(): void {
    this.editForm = this.fb.group({
      first_name: ['', Validators.required],
      last_name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      admission_number: [''],
      employee_id: [''],
      grade: [''],
      section: [''],
      designation: [''],
      date_of_birth: [''],
      gender: ['Male'],
      current_address: ['']
    });
  }

  loadBatchDetails(): void {
    this.loading = true;
    this.importService.getBatchDetails(this.batchId).subscribe({
      next: (data) => {
        this.batch = data;
        this.loading = false;
        this.loadPreview();
      },
      error: (err) => {
        this.loading = false;
        const msg = err?.error?.message || 'Failed to load import batch details';
        this.snackBar.open(msg, 'Close', { duration: 4000 });
        this.onBack();
      }
    });
  }

  loadPreview(page = 1): void {
    if (!this.batch) return;
    this.loadingPreview = true;
    this.previewCurrentPage = page;

    const filter = this.statusFilter === 'all' ? undefined : this.statusFilter;

    this.importService.getPreview(this.batch.entity_type, this.batchId, page, this.previewPageSize, filter).subscribe({
      next: (res) => {
        this.previewRecords = res.data;
        this.totalPreviewRecords = res.meta.total;
        this.loadingPreview = false;
      },
      error: () => {
        this.loadingPreview = false;
        this.snackBar.open('Failed to load batch records', 'Close', { duration: 3000 });
      }
    });
  }

  onTabChange(tabIndex: number): void {
    if (tabIndex === 0 && this.previewRecords.length === 0) {
      this.loadPreview(1);
    }
  }

  onStatusFilterChange(filterValue: string): void {
    this.statusFilter = (filterValue as 'all' | 'valid' | 'invalid') || 'all';
    this.loadPreview(1);
  }

  onPreviewPageChange(event: PageEvent): void {
    this.previewPageSize = event.pageSize;
    this.loadPreview(event.pageIndex + 1);
  }

  onBack(): void {
    this.router.navigate([`${moduleBasePath(this.router, 'imports')}/history`]);
  }

  revertBatch(): void {
    if (!this.batch) return;
    const completedDate = this.batch.import_completed_at ? new Date(this.batch.import_completed_at) : new Date(this.batch.created_at);
    const daysSinceCompleted = Math.max(0, Math.floor((new Date().getTime() - completedDate.getTime()) / (1000 * 60 * 60 * 24)));
    const isOver30Days = daysSinceCompleted > 30;

    const dialogRef = this.dialog.open(RevertConfirmDialogComponent, {
      width: '540px',
      disableClose: true,
      data: {
        batchId: this.batch.batch_id,
        entityType: this.batch.entity_type || 'student',
        totalRows: this.batch.total_rows || 0,
        importedRows: this.batch.imported_rows || 0,
        completedAt: this.batch.import_completed_at || this.batch.created_at,
        daysSinceCompleted,
        isOver30Days,
        isSuperAdmin: this.isSuperAdmin
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result || result.action === 'cancel' || !this.batch) {
        return;
      }

      if (result.action === 'request_approval') {
        this.isReverting = true;
        this.importService.requestRevertApproval(this.batch.batch_id, result.reason || '').subscribe({
          next: (res) => {
            this.isReverting = false;
            this.snackBar.open(res.message || 'Revert approval request submitted to Super Admin.', 'Close', { duration: 5000 });
            this.loadBatchDetails();
          },
          error: (err) => {
            this.isReverting = false;
            const msg = err?.error?.message || 'Failed to request revert approval';
            this.snackBar.open(msg, 'Close', { duration: 5000 });
          }
        });
      } else if (result.action === 'revert') {
        this.isReverting = true;
        this.importService.revertImport(this.batch.entity_type, this.batch.batch_id).subscribe({
          next: (res) => {
            this.isReverting = false;
            this.snackBar.open(res.message || 'Batch successfully reverted back to staging', 'Close', { duration: 4000 });
            this.loadBatchDetails();
          },
          error: (err) => {
            this.isReverting = false;
            const errMsg = err?.error?.message || 'Failed to revert import batch';
            this.snackBar.open(errMsg, 'Close', { duration: 6000 });
          }
        });
      }
    });
  }

  approveRevert(): void {
    if (!this.batch) return;
    const dialogRef = this.dialog.open(RevertRemarksDialogComponent, {
      width: '440px',
      data: {
        title: 'Approve revert',
        message: `Approve revert for batch "${this.batch.batch_id}"? Optional remarks can be left empty.`,
        label: 'Remarks',
        required: false,
        confirmLabel: 'Approve'
      }
    });
    dialogRef.afterClosed().subscribe(remarks => {
      if (remarks === undefined) {
        return;
      }
      this.isReverting = true;
      this.importService.approveRevertRequest(this.batch!.batch_id, remarks).subscribe({
        next: (res) => {
          this.isReverting = false;
          this.snackBar.open(res.message || 'Revert approved and executed successfully.', 'Close', { duration: 5000 });
          this.loadBatchDetails();
        },
        error: (err) => {
          this.isReverting = false;
          const errMsg = err?.error?.message || 'Failed to approve revert request';
          this.snackBar.open(errMsg, 'Close', { duration: 6000 });
        }
      });
    });
  }

  rejectRevert(): void {
    if (!this.batch) return;
    const dialogRef = this.dialog.open(RevertRemarksDialogComponent, {
      width: '440px',
      data: {
        title: 'Reject revert',
        message: `Reject revert request for batch "${this.batch.batch_id}". A rejection reason is required.`,
        label: 'Rejection reason',
        required: true,
        confirmLabel: 'Reject'
      }
    });
    dialogRef.afterClosed().subscribe(reason => {
      if (reason === undefined) {
        return;
      }
      this.isReverting = true;
      this.importService.rejectRevertRequest(this.batch!.batch_id, reason).subscribe({
        next: (res) => {
          this.isReverting = false;
          this.snackBar.open(res.message || 'Revert request rejected.', 'Close', { duration: 5000 });
          this.loadBatchDetails();
        },
        error: (err) => {
          this.isReverting = false;
          const errMsg = err?.error?.message || 'Failed to reject revert request';
          this.snackBar.open(errMsg, 'Close', { duration: 6000 });
        }
      });
    });
  }

  editBatch(): void {
    if (!this.batch) return;
    const route = `${moduleBasePath(this.router, 'imports')}/${this.batch.entity_type === 'teacher' ? 'teachers' : 'students'}`;
    this.router.navigate([route], { queryParams: { batch_id: this.batch.batch_id } });
  }

  downloadFailedRows(): void {
    if (!this.batch) return;
    this.importService.downloadFailedRows(this.batch.entity_type, this.batch.batch_id).subscribe({
      next: (blob) => {
        this.importService.downloadBlob(
          blob,
          `${this.batch?.entity_type}_import_failed_rows_${this.batch?.batch_id}.xlsx`
        );
        this.snackBar.open('Invalid records downloaded successfully', 'Close', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to download invalid records report', 'Close', { duration: 3000 });
      }
    });
  }

  openEditModal(record: any): void {
    this.editingRecord = record;
    this.editForm.patchValue({
      first_name: record.first_name || '',
      last_name: record.last_name || '',
      email: record.email || '',
      phone: record.phone || '',
      admission_number: record.admission_number || '',
      employee_id: record.employee_id || '',
      grade: record.grade || '',
      section: record.section || '',
      designation: record.designation || '',
      date_of_birth: record.date_of_birth ? record.date_of_birth.substring(0, 10) : '',
      gender: record.gender || 'Male',
      current_address: record.current_address || ''
    });
  }

  closeEditModal(): void {
    this.editingRecord = null;
    this.editForm.reset();
  }

  saveRecordEdit(): void {
    if (!this.editingRecord || !this.editForm.valid || !this.batch) {
      this.snackBar.open('Please fill all required fields correctly', 'Close', { duration: 3000 });
      return;
    }

    this.isSavingRecord = true;
    const formValues = this.editForm.value;

    this.importService.updateRecord(this.batch.entity_type, this.editingRecord.id, formValues).subscribe({
      next: (response) => {
        this.isSavingRecord = false;
        this.snackBar.open(response.message || 'Record updated and re-validated', 'Close', { duration: 3000 });
        this.closeEditModal();
        this.loadBatchDetails();
      },
      error: (err) => {
        this.isSavingRecord = false;
        const msg = err?.error?.message || 'Failed to update record';
        this.snackBar.open(msg, 'Close', { duration: 4000 });
      }
    });
  }

  formatDate(date: string | null | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleString();
  }

  formatFileSize(bytes: number | null | undefined): string {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  getStatusClass(status?: string): string {
    switch (status?.toLowerCase()) {
      case 'completed': return 'completed';
      case 'reverted': return 'reverted';
      case 'validated': return 'validated';
      case 'uploaded': return 'uploaded';
      case 'failed': return 'failed';
      case 'cancelled': return 'cancelled';
      default: return 'uploaded';
    }
  }
}
