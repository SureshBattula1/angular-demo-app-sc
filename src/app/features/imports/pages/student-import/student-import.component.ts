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
import { moduleBasePath } from '../../../../core/utils/settings-module-path.util';
import { ApiService } from '../../../../core/services/api.service';
import { BranchService } from '../../../branches/services/branch.service';
import { ImportContext, ImportRecord, ValidationResult } from '../../../../core/models/import.model';
import { GradeService } from '../../../grades/services/grade.service';
import { AcademicYearService, AcademicYear } from '../../../settings/services/academic-year.service';
import { RoleService } from '../../../settings/services/role.service';
import { Role } from '../../../../core/models/role.model';

@Component({
  selector: 'app-student-import',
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
  templateUrl: './student-import.component.html',
  styleUrls: ['./student-import.component.scss']
})
export class StudentImportComponent implements OnInit {
  @ViewChild('stepper') stepper!: MatStepper;
  
  contextForm!: FormGroup;
  uploadForm!: FormGroup;

  branches: any[] = [];
  grades: any[] = [];
  sections: any[] = [];
  academicYears: AcademicYear[] = [];
  studentRole: Role | null = null;
  loadingRole = false;

  loadingGrades = false;
  loadingSections = false;
  loadingAcademicYears = false;

  selectedFile: File | null = null;
  currentBatchId: string | null = null;
  
  // Stepper state
  isContextLoading = false;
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
  selectedTab = 0; // 0: All, 1: Valid, 2: Invalid

  // Inline row edit state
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
    { key: 'admission_number', label: 'Admission No.', required: true },
    { key: 'admission_date', label: 'Admission Date', required: true },
    { key: 'roll_number', label: 'Roll No.' },
    { key: 'grade', label: 'Grade', required: true },
    { key: 'section', label: 'Section' },
    { key: 'date_of_birth', label: 'Date of Birth', required: true },
    { key: 'gender', label: 'Gender', required: true },
    { key: 'blood_group', label: 'Blood Group' },
    { key: 'category', label: 'Category' },
    { key: 'current_address', label: 'Address', required: true },
    { key: 'city', label: 'City', required: true },
    { key: 'state', label: 'State', required: true },
    { key: 'pincode', label: 'Pincode', required: true },
    { key: 'father_name', label: 'Father Name', required: true },
    { key: 'father_phone', label: 'Father Phone', required: true },
    { key: 'father_qualification', label: 'Father Qualification' },
    { key: 'mother_name', label: 'Mother Name', required: true },
    { key: 'mother_phone', label: 'Mother Phone' },
    { key: 'mother_qualification', label: 'Mother Qualification' },
    { key: 'guardian_name', label: 'Guardian Name' },
    { key: 'emergency_contact_name', label: 'Emergency Name', required: true },
    { key: 'emergency_contact_phone', label: 'Emergency Phone', required: true },
  ];

  displayedColumns: string[] = this.previewColumns.map(c => c.key);

  isResumedBatch = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private importService: ImportService,
    private apiService: ApiService,
    private branchService: BranchService,
    private gradeService: GradeService,
    private academicYearService: AcademicYearService,
    private roleService: RoleService,
    private snackBar: MatSnackBar
  ) {
    this.initializeForms();
  }

  ngOnInit(): void {
    this.loadBranches();
    this.loadAcademicYears();
    this.loadStudentRole();
    this.setupDynamicSectionLoading();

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
      branch_id: ['', Validators.required],
      grade: ['', Validators.required],
      section: [''],
      academic_year_id: ['', Validators.required],
      academic_year: ['', Validators.required]
    });

    // Synchronize academic_year string name whenever academic_year_id is selected
    this.contextForm.get('academic_year_id')?.valueChanges.subscribe(ayId => {
      if (ayId) {
        const found = this.academicYears.find(y => y.id === ayId || String(y.id) === String(ayId));
        if (found) {
          this.contextForm.patchValue({ academic_year: found.name }, { emitEvent: false });
        }
      }
    });

    this.uploadForm = this.fb.group({
      file: [null, Validators.required]
    });

    this.editForm = this.fb.group({
      first_name: ['', Validators.required],
      last_name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      admission_number: ['', Validators.required],
      admission_date: ['', Validators.required],
      roll_number: [''],
      grade: ['', Validators.required],
      section: [''],
      date_of_birth: ['', Validators.required],
      gender: ['', Validators.required],
      current_address: ['', Validators.required],
      city: ['', Validators.required],
      state: ['', Validators.required],
      pincode: ['', Validators.required],
      father_name: ['', Validators.required],
      father_phone: ['', Validators.required],
      mother_name: ['', Validators.required],
      emergency_contact_name: ['', Validators.required],
      emergency_contact_phone: ['', Validators.required],
    });
  }

  /**
   * Setup listeners: branch -> grades, branch+grade -> sections
   */
  setupDynamicSectionLoading(): void {
    // Listen to branch changes: load grades for branch, clear grade/section
    this.contextForm.get('branch_id')?.valueChanges.subscribe(branchId => {
      if (branchId) {
        this.loadGradesForBranch(branchId);
        this.contextForm.patchValue({ grade: '', section: '' }, { emitEvent: false });
        this.grades = [];
        this.sections = [];
      } else {
        this.grades = [];
        this.sections = [];
      }
    });

    // Listen to grade changes: load sections for branch+grade
    this.contextForm.get('grade')?.valueChanges.subscribe(grade => {
      if (grade) {
        const branchId = this.contextForm.get('branch_id')?.value;
        if (branchId) {
          this.loadSections(branchId, grade);
          this.contextForm.patchValue({ section: '' }, { emitEvent: false });
        }
      } else {
        this.sections = [];
      }
    });
  }

  loadAcademicYears(): void {
    this.loadingAcademicYears = true;
    this.academicYearService.getList({ include_past: 1, per_page: 100 }).subscribe({
      next: (response) => {
        this.loadingAcademicYears = false;
        if (response.success && response.data) {
          this.academicYears = response.data;
          const current = this.academicYears.find(y => y.is_current) ?? this.academicYears.find(y => y.is_active);
          if (current && !this.contextForm.get('academic_year_id')?.value) {
            this.contextForm.patchValue({ 
              academic_year_id: current.id,
              academic_year: current.name 
            }, { emitEvent: false });
          }
        }
      },
      error: () => {
        this.loadingAcademicYears = false;
        this.academicYears = [];
      }
    });
  }

  loadBranches(): void {
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (response) => {
        this.branches = response.data || [];

        if (response.can_select_branch === false && response.user_branch_id) {
          this.contextForm.patchValue({ branch_id: response.user_branch_id });
        }
      },
      error: () => {
        this.showError('Failed to load branches');
      }
    });
  }

  loadGradesForBranch(branchId: number): void {
    this.loadingGrades = true;
    this.gradeService.getGrades({ branch_id: branchId }).subscribe({
      next: (response) => {
        this.loadingGrades = false;
        if (response.success && response.data) {
          this.grades = response.data.filter((g: any) => g.is_active);
        } else {
          this.grades = [];
        }
      },
      error: () => {
        this.loadingGrades = false;
        this.grades = [];
        this.showError('Failed to load grades');
      }
    });
  }

  /**
   * Load sections filtered by branch and grade
   */
  loadSections(branchId: number, grade: string): void {
    this.loadingSections = true;
    const url = `/sections?branch_id=${branchId}&grade_level=${grade}`;
    this.apiService.get(url).subscribe({
      next: (response: any) => {
        this.loadingSections = false;
        this.sections = response.data?.data || response.data || response;
      },
      error: () => {
        this.loadingSections = false;
        this.sections = [];
        this.showError('Failed to load sections');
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
    this.importService.downloadTemplate('student').subscribe({
      next: (blob) => {
        this.importService.downloadBlob(blob, `student_import_template_${new Date().toISOString().split('T')[0]}.xlsx`);
        this.showSuccess('Template downloaded successfully');
      },
      error: () => {
        this.showError('Failed to download template');
      }
    });
  }

  uploadFile(): void {
    // Validate file is selected
    if (!this.selectedFile) {
      this.showError('Please select a file');
      return;
    }

    // Validate context form
    if (!this.contextForm.valid) {
      this.showError('Please fill all required context fields: Branch, Grade, and Academic Year');
      
      // Mark all fields as touched to show errors
      Object.keys(this.contextForm.controls).forEach(key => {
        this.contextForm.get(key)?.markAsTouched();
      });
      return;
    }

    this.isUploading = true;
    const context: ImportContext = this.contextForm.value;

    this.importService.uploadFile('student', this.selectedFile, context).subscribe({
      next: (response) => {
        this.currentBatchId = response.batch_id;
        this.isUploading = false;
        this.showSuccess('File uploaded successfully - validating...');
        
        // 🔥 Move to next step (validation)
        setTimeout(() => {
          if (this.stepper) {
            this.stepper.next();
          }
        }, 500);
        
        this.validateImport();
      },
      error: (err) => {
        this.isUploading = false;
        
        // 🔥 Detailed error logging
        
        // Show detailed error message
        let errorMsg = 'File upload failed';
        if (err.error?.errors) {
          // Laravel validation errors
          const errors = Object.values(err.error.errors).flat();
          errorMsg = errors.join(', ');
        } else if (err.error?.message) {
          errorMsg = err.error.message;
        }
        
        this.showError(errorMsg);
      }
    });
  }

  validateImport(): void {
    if (!this.currentBatchId) return;

    this.isValidating = true;

    this.importService.validateImport('student', this.currentBatchId).subscribe({
      next: (result) => {
        this.validationResult = result;
        this.isValidating = false;
        this.showSuccess(`Validation completed: ${result.valid_rows} valid, ${result.invalid_rows} invalid`);
        this.loadPreview();
        
        // 🔥 Already on validation step, no need to move
      },
      error: () => {
        this.isValidating = false;
        this.showError('Validation failed');
      }
    });
  }

  loadPreview(page = 1, status?: 'valid' | 'invalid' | 'all'): void {
    if (!this.currentBatchId) return;


    this.importService.getPreview('student', this.currentBatchId, page, this.pageSize, status).subscribe({
      next: (preview) => {
        this.previewData = preview.data;
        this.previewSummary = preview.summary;
        this.totalRecords = preview.meta.total;
        this.currentPage = preview.meta.current_page;
        
        // 🔥 Debug logging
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
    
    // 🔥 Debug logging
    
    // 🔥 Clear previous data before loading new
    this.previewData = [];
    
    this.loadPreview(1, status);
  }

  onPageChange(event: any): void {
    // 🔥 Preserve the current status filter when paginating
    let status: 'valid' | 'invalid' | 'all' | undefined = undefined;
    if (this.selectedTab === 1) status = 'valid';
    if (this.selectedTab === 2) status = 'invalid';
    
    this.loadPreview(event.pageIndex + 1, status);
  }

  commitImport(): void {
    if (!this.currentBatchId) return;

    this.isImporting = true;

    const commitOptions = {
      skip_invalid: true,
      role_id: this.studentRole?.id
    };

    this.importService.commitImport('student', this.currentBatchId, commitOptions).subscribe({
      next: (result) => {
        this.isImporting = false;
        this.showSuccess(`Successfully imported ${result.imported_count} students with ${this.studentRole?.name || 'Student'} role`);
        setTimeout(() => {
          this.router.navigate([`${moduleBasePath(this.router, 'imports')}/history`]);
        }, 1500);
      },
      error: () => {
        this.isImporting = false;
        this.showError('Import failed');
      }
    });
  }

  loadStudentRole(): void {
    this.loadingRole = true;
    this.roleService.getAllRoles().subscribe({
      next: (response) => {
        this.loadingRole = false;
        const roles = response.data || [];
        this.studentRole = roles.find(r =>
          r.name?.toLowerCase() === 'student' ||
          r.slug?.toLowerCase().includes('student')
        ) || null;
      },
      error: () => {
        this.loadingRole = false;
      }
    });
  }

  cancelImport(): void {
    if (!this.currentBatchId) {
      this.router.navigate([moduleBasePath(this.router, 'imports')]);
      return;
    }

    if (confirm('Are you sure you want to cancel this import?')) {
      this.importService.cancelImport('student', this.currentBatchId).subscribe({
        next: () => {
          this.showSuccess('Import cancelled');
          this.router.navigate([moduleBasePath(this.router, 'imports')]);
        },
        error: () => {
          this.showError('Failed to cancel import');
        }
      });
    }
  }

  downloadFailedRows(): void {
    if (!this.currentBatchId) return;
    this.importService.downloadFailedRows('student', this.currentBatchId).subscribe({
      next: (blob) => {
        this.importService.downloadBlob(blob, `student_import_failed_rows_${this.currentBatchId}.xlsx`);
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
      admission_number: record.admission_number || '',
      admission_date: record.admission_date ? record.admission_date.substring(0, 10) : '',
      roll_number: record.roll_number || '',
      grade: record.grade || '',
      section: record.section || '',
      date_of_birth: record.date_of_birth ? record.date_of_birth.substring(0, 10) : '',
      gender: record.gender || 'Male',
      current_address: record.current_address || '',
      city: record.city || '',
      state: record.state || '',
      pincode: record.pincode || '',
      father_name: record.father_name || '',
      father_phone: record.father_phone || '',
      mother_name: record.mother_name || '',
      emergency_contact_name: record.emergency_contact_name || '',
      emergency_contact_phone: record.emergency_contact_phone || '',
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
    this.importService.updateRecord('student', this.editingRecord.id, this.editForm.value).subscribe({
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


