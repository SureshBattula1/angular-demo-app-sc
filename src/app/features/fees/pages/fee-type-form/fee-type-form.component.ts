import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { FeeTypeService } from '../../services/fee-type.service';
import { BranchService } from '../../../branches/services/branch.service';
import { AcademicYearService, AcademicYear } from '../../../settings/services/academic-year.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
@Component({
  selector: 'app-fee-type-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  templateUrl: './fee-type-form.component.html',
  styleUrls: ['./fee-type-form.component.scss']
})
export class FeeTypeFormComponent implements OnInit {
  feeTypeForm!: FormGroup;
  loading = false;
  submitting = false;
  isEditMode = false;
  feeTypeId?: string | number;
  returnTab = 'types';
  
  branches: any[] = [];
  academicYears: AcademicYear[] = [];
  private currentAcademicYearId: string | number | null = null;
  
  constructor(
    private fb: FormBuilder,
    private feeTypeService: FeeTypeService,
    private branchService: BranchService,
    private academicYearService: AcademicYearService,
    private academicYearContext: AcademicYearContextService,
    private errorHandler: ErrorHandlerService,
    private router: Router,
    private route: ActivatedRoute
  ) {}
  
  ngOnInit(): void {
    this.initializeForm();
    this.loadBranches();
    this.loadAcademicYears();
    
    // Check if edit mode
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.isEditMode = true;
        this.feeTypeId = params['id'];
        this.loadFeeType();
      }
    });
    
    // Get return tab from query params
    this.route.queryParams.subscribe(params => {
      this.returnTab = params['returnTab'] || 'types';
    });
  }
  
  initializeForm(): void {
    this.feeTypeForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      code: ['', [Validators.required, Validators.maxLength(50)]],
      description: [''],
      branch_id: ['', Validators.required],
      academic_year_id: [null, Validators.required],
      is_mandatory: [true],
      is_refundable: [false],
      is_active: [true]
    });
  }
  
  loadBranches(): void {
    this.branchService.getBranchesForEdit(this.feeTypeForm?.get('branch_id')?.value).subscribe({
      next: (response: any) => {
        if (response.success && response.data) {
          this.branches = response.data;
          if (!this.isEditMode && this.branches.length === 1 && !this.feeTypeForm.get('branch_id')?.value) {
            this.feeTypeForm.patchValue({ branch_id: this.branches[0].id }, { emitEvent: false });
          }
        }
      },
      error: () => {
      }
    });
  }

  loadAcademicYears(): void {
    this.academicYearService.getList({ include_past: 1, per_page: 100 }).subscribe({
      next: (response: any) => {
        if (response.success && response.data) {
          this.academicYears = response.data;

          const contextId = this.academicYearContext.effectiveYearId();
          const fromContext = contextId != null
            ? this.academicYears.find(y => String(y.id) === String(contextId))
            : null;
          const current = fromContext || this.academicYears.find(y => y.is_current)
            || this.academicYears.find(y => y.is_active);
          this.currentAcademicYearId = current?.id ?? null;

          // Default academic year when the control is still empty.
          const ctrl = this.feeTypeForm.get('academic_year_id');
          if (ctrl && this.currentAcademicYearId != null && (ctrl.value == null || ctrl.value === '')) {
            ctrl.setValue(this.currentAcademicYearId);
          }
        }
      },
      error: () => {}
    });
  }
  
  loadFeeType(): void {
    if (!this.feeTypeId) return;
    
    this.loading = true;
    this.feeTypeService.getFeeType(this.feeTypeId).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.feeTypeForm.patchValue(response.data);
          this.loadBranches();
          this.feeTypeForm.get('branch_id')?.disable({ emitEvent: false });

          // Backward compatibility: if this fee type is from before academic_year_id existed
          // and the API returns no value, fall back to current academic year.
          if (!response.data?.academic_year_id && this.currentAcademicYearId != null) {
            this.feeTypeForm.get('academic_year_id')?.setValue(this.currentAcademicYearId);
          }
        }
        this.loading = false;
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.loading = false;
        this.onCancel();
      }
    });
  }
  
  onSubmit(): void {
    if (this.feeTypeForm.invalid) {
      this.errorHandler.showError('Please fill in all required fields');
      Object.keys(this.feeTypeForm.controls).forEach(key => {
        this.feeTypeForm.controls[key].markAsTouched();
      });
      return;
    }
    
    this.submitting = true;
    const formData = this.feeTypeForm.getRawValue();
    
    const request = this.isEditMode
      ? this.feeTypeService.updateFeeType(this.feeTypeId!, formData)
      : this.feeTypeService.createFeeType(formData);
    
    request.subscribe({
      next: (response) => {
        if (response.success) {
          this.errorHandler.showSuccess(
            `Fee type ${this.isEditMode ? 'updated' : 'created'} successfully`
          );
          this.router.navigate(['/fees'], {
            queryParams: { tab: this.returnTab }
          });
        } else {
          this.errorHandler.showError(response.message || 'Operation failed');
        }
        this.submitting = false;
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.submitting = false;
      }
    });
  }
  
  onCancel(): void {
    this.router.navigate(['/fees'], {
      queryParams: { tab: this.returnTab }
    });
  }
  
  generateCode(): void {
    const name = this.feeTypeForm.get('name')?.value;
    if (name) {
      const code = name
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '_')
        .substring(0, 20);
      this.feeTypeForm.patchValue({ code });
    }
  }
}

