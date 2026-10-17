import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatChipsModule } from '@angular/material/chips';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { ImportService } from '../../services/import.service';
import { ApiService } from '../../../../core/services/api.service';
import { ImportContext, ImportRecord, ValidationResult } from '../../../../core/models/import.model';

@Component({
  selector: 'app-teacher-import',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatStepperModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatIconModule,
    MatProgressBarModule,
    MatTableModule,
    MatPaginatorModule,
    MatChipsModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTabsModule
  ],
  templateUrl: './teacher-import.component.html',
  styleUrls: ['./teacher-import.component.scss']
})
export class TeacherImportComponent implements OnInit {
  @ViewChild('stepper') stepper!: MatStepper;

  contextForm!: FormGroup;
  uploadForm!: FormGroup;

  branches: any[] = [];
  selectedFile: File | null = null;
  currentBatchId: string | null = null;
  
  // Stepper state
  isUploading = false;
  isValidating = false;
  isImporting = false;

  // Validation results
  validationResult: ValidationResult | null = null;
  previewData: ImportRecord[] = [];
  previewSummary: any = null;
  currentPage = 1;
  pageSize = 25;
  pageSizeOptions = [25, 50, 100];
  totalRecords = 0;
  selectedTab = 0;

  // Inline row editing
  editingRecord: any = null;
  editForm!: FormGroup;
  isUpdatingRecord = false;

  // All review columns with required flag (required mirrors the API/Excel validation).
  // Rendered dynamically so the review shows every field; required headers get a red *.
  previewColumns: { key: string; label: string; required?: boolean }[] = [
    { key: 'row_number', label: '#' },
    { key: 'actions', label: 'Actions' },
    { key: 'status', label: 'Status' },
    { key: 'errors', label: 'Errors' },
    { key: 'first_name', label: 'First Name', required: true },
    { key: 'last_name', label: 'Last Name', required: true },
    { key: 'email', label: 'Email', required: true },
    { key: 'phone', label: 'Phone' },
    { key: 'employee_id', label: 'Employee ID', required: true },
    { key: 'joining_date', label: 'Joining Date', required: true },
    { key: 'designation', label: 'Designation', required: true },
    { key: 'employee_type', label: 'Employee Type', required: true },
    { key: 'qualification', label: 'Qualification' },
    { key: 'specialization', label: 'Specialization' },
    { key: 'subjects', label: 'Subjects' },
    { key: 'date_of_birth', label: 'Date of Birth', required: true },
    { key: 'gender', label: 'Gender', required: true },
    { key: 'current_address', label: 'Address', required: true },
    { key: 'basic_salary', label: 'Basic Salary', required: true },
  ];

  displayedColumns: string[] = this.previewColumns.map(c => c.key);

  isResumedBatch = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private importService: ImportService,
    private apiService: ApiService,
    private snackBar: MatSnackBar
  ) {
    this.initializeForms();
  }

  ngOnInit(): void {
    this.loadBranches();

    // Listen to query params for resuming an import batch (e.g. from history or revert)
    this.route.queryParams.subscribe(params => {
      const batchId = params['batch_id'];
      if (batchId) {
        this.currentBatchId = batchId;
        this.isResumedBatch = true;
        setTimeout(() => {
          if (this.stepper) {
            this.stepper.selectedIndex = 2; // Jump to Preview/Validation step
          }
          this.loadPreview();
        }, 300);
      }
    });
  }

  initializeForms(): void {
    this.contextForm = this.fb.group({
      branch_id: ['', Validators.required]
    });

    this.uploadForm = this.fb.group({
      file: [null, Validators.required]
    });

    this.editForm = this.fb.group({
      first_name: ['', Validators.required],
      last_name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      employee_id: ['', Validators.required],
      joining_date: ['', Validators.required],
      designation: ['', Validators.required],
      employee_type: ['', Validators.required],
      qualification: [''],
      specialization: [''],
      date_of_birth: ['', Validators.required],
      gender: ['', Validators.required],
      current_address: ['', Validators.required],
      basic_salary: ['', [Validators.required, Validators.min(0)]],
    });
  }

  loadBranches(): void {
    this.apiService.get('/branches/accessible').subscribe({
      next: (response: any) => {
        this.branches = response.data || response;
        
        // Auto-select branch for restricted users
        if (response.can_select_branch === false && response.user_branch_id) {
          this.contextForm.patchValue({ branch_id: response.user_branch_id });
        }
      },
      error: () => {
        this.showError('Failed to load branches');
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.selectedFile = input.files[0];
      this.uploadForm.patchValue({ file: this.selectedFile });
    }
  }

  downloadTemplate(): void {
    this.importService.downloadTemplate('teacher').subscribe({
      next: (blob) => {
        this.importService.downloadBlob(blob, `teacher_import_template_${new Date().toISOString().split('T')[0]}.xlsx`);
        this.showSuccess('Template downloaded successfully');
      },
      error: () => {
        this.showError('Failed to download template');
      }
    });
  }

  uploadFile(): void {
    if (!this.selectedFile || !this.contextForm.valid) {
      this.showError('Please select a file and branch');
      return;
    }

    this.isUploading = true;
    const context: ImportContext = {
      branch_id: this.contextForm.get('branch_id')?.value
    };

    this.importService.uploadFile('teacher', this.selectedFile, context).subscribe({
      next: (response) => {
        this.currentBatchId = response.batch_id;
        this.isUploading = false;
        this.showSuccess('File uploaded successfully - validating...');
        
        // 🔥 Auto-advance to next step
        setTimeout(() => {
          if (this.stepper) {
            this.stepper.next();
          }
        }, 500);
        
        this.validateImport();
      },
      error: () => {
        this.isUploading = false;
        this.showError('File upload failed');
      }
    });
  }

  validateImport(): void {
    if (!this.currentBatchId) return;

    this.isValidating = true;

    this.importService.validateImport('teacher', this.currentBatchId).subscribe({
      next: (result) => {
        this.validationResult = result;
        this.isValidating = false;
        this.showSuccess(`Validation completed: ${result.valid_rows} valid, ${result.invalid_rows} invalid`);
        
        this.loadPreview();
      },
      error: () => {
        this.isValidating = false;
        this.showError('Validation failed');
      }
    });
  }

  loadPreview(page = 1, status?: 'valid' | 'invalid' | 'all'): void {
    if (!this.currentBatchId) return;

    this.importService.getPreview('teacher', this.currentBatchId, page, this.pageSize, status).subscribe({
      next: (preview) => {
        this.previewData = preview.data;
        this.previewSummary = preview.summary;
        this.totalRecords = preview.meta.total;
        this.currentPage = preview.meta.current_page;
      },
      error: () => {
        this.showError('Failed to load preview');
      }
    });
  }

  onTabChange(index: number): void {
    this.selectedTab = index;
    let status: 'valid' | 'invalid' | 'all' | undefined = undefined;
    
    if (index === 1) status = 'valid';
    if (index === 2) status = 'invalid';
    
    // Clear previous data before loading new
    this.previewData = [];
    
    this.loadPreview(1, status);
  }

  onPageChange(event: any): void {
    // Preserve the current status filter when paginating
    let status: 'valid' | 'invalid' | 'all' | undefined = undefined;
    if (this.selectedTab === 1) status = 'valid';
    if (this.selectedTab === 2) status = 'invalid';
    
    this.loadPreview(event.pageIndex + 1, status);
  }

  commitImport(): void {
    if (!this.currentBatchId) return;

    this.isImporting = true;

    this.importService.commitImport('teacher', this.currentBatchId, { skip_invalid: true }).subscribe({
      next: (result) => {
        this.isImporting = false;
        this.showSuccess(`Successfully imported ${result.imported_count} teachers`);
        setTimeout(() => {
          this.router.navigate(['/imports/history']);
        }, 1500);
      },
      error: () => {
        this.isImporting = false;
        this.showError('Import failed');
      }
    });
  }

  cancelImport(): void {
    if (!this.currentBatchId) {
      this.router.navigate(['/imports']);
      return;
    }

    if (confirm('Are you sure you want to cancel this import?')) {
      this.importService.cancelImport('teacher', this.currentBatchId).subscribe({
        next: () => {
          this.showSuccess('Import cancelled');
          this.router.navigate(['/imports']);
        },
        error: () => {
          this.showError('Failed to cancel import');
        }
      });
    }
  }

  downloadFailedRows(): void {
    if (!this.currentBatchId) return;
    this.importService.downloadFailedRows('teacher', this.currentBatchId).subscribe({
      next: (blob) => {
        this.importService.downloadBlob(blob, `teacher_import_failed_rows_${this.currentBatchId}.xlsx`);
        this.showSuccess('Failed records downloaded successfully');
      },
      error: () => {
        this.showError('Failed to download invalid records report');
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
      employee_id: record.employee_id || '',
      joining_date: record.joining_date ? record.joining_date.substring(0, 10) : '',
      designation: record.designation || '',
      employee_type: record.employee_type || 'Permanent',
      qualification: record.qualification || '',
      specialization: record.specialization || '',
      date_of_birth: record.date_of_birth ? record.date_of_birth.substring(0, 10) : '',
      gender: record.gender || 'Male',
      current_address: record.current_address || '',
      basic_salary: record.basic_salary || '',
    });
  }

  closeEditModal(): void {
    this.editingRecord = null;
  }

  saveRecordEdit(): void {
    if (!this.editingRecord || !this.editForm.valid) {
      this.showError('Please fill all required fields correctly');
      return;
    }

    this.isUpdatingRecord = true;
    this.importService.updateRecord('teacher', this.editingRecord.id, this.editForm.value).subscribe({
      next: (response) => {
        this.isUpdatingRecord = false;
        this.showSuccess('Record updated and re-validated successfully!');
        this.previewSummary = response.summary;
        
        // Update the record in previewData list
        const idx = this.previewData.findIndex(r => r.id === this.editingRecord.id);
        if (idx !== -1) {
          this.previewData[idx] = { ...this.previewData[idx], ...response.data };
          this.previewData = [...this.previewData];
        }
        
        this.closeEditModal();
      },
      error: (err) => {
        this.isUpdatingRecord = false;
        this.showError(err.error?.message || 'Failed to update record');
      }
    });
  }

  private showSuccess(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 3000,
      panelClass: ['success-snackbar']
    });
  }

  private showError(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 5000,
      panelClass: ['error-snackbar']
    });
  }
}
