import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { GroupService } from '../../services/group.service';
import { BranchService } from '../../../branches/services/branch.service';
import { AcademicYearService, AcademicYear } from '../../../settings/services/academic-year.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { StudentGroup } from '../../../../core/models/class-section.model';
@Component({
  selector: 'app-group-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  templateUrl: './group-form.component.html',
  styleUrls: ['./group-form.component.scss']
})
export class GroupFormComponent implements OnInit {
  groupForm!: FormGroup;
  isEditMode = false;
  isLoading = false;
  groupId?: string;
  currentGroup?: StudentGroup;
  
  groupTypes = [
    { value: 'Academic', label: 'Academic', icon: 'school' },
    { value: 'Sports', label: 'Sports', icon: 'sports' },
    { value: 'Cultural', label: 'Cultural', icon: 'theater_comedy' },
    { value: 'Club', label: 'Club', icon: 'groups' }
  ];
  
  branches: any[] = [];
  academicYears: AcademicYear[] = [];

  constructor(
    private fb: FormBuilder,
    private groupService: GroupService,
    private branchService: BranchService,
    private academicYearService: AcademicYearService,
    private academicYearContext: AcademicYearContextService,
    private router: Router,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadBranches();
    this.loadAcademicYears();
    
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.groupId = params['id'];
        this.isEditMode = true;
        this.loadGroup(this.groupId!);
      }
    });
  }

  private initForm(): void {
    this.groupForm = this.fb.group({
      branch_id: [null, Validators.required],
      name: ['', [Validators.required, Validators.maxLength(255)]],
      code: ['', [Validators.required, Validators.maxLength(50)]],
      type: ['Academic', Validators.required],
      academic_year_id: [null, [Validators.required]],
      description: [''],
      is_active: [true]
    });
  }

  private loadAcademicYears(): void {
    this.academicYearService.getList({ include_past: 1, per_page: 100 }).subscribe({
      next: (response: any) => {
        if (response.success && response.data) {
          this.academicYears = response.data;
          const contextId = this.academicYearContext.effectiveYearId();
          const fromContext = contextId != null
            ? this.academicYears.find(ay => String(ay.id) === String(contextId))
            : null;
          const current = fromContext ?? this.academicYears.find(ay => ay.is_current) ?? this.academicYears[0];
          if (current && !this.groupForm?.get('academic_year_id')?.value) {
            this.groupForm?.patchValue({ academic_year_id: current.id }, { emitEvent: false });
          }
        }
      }
    });
  }

  private loadGroup(id: string | number): void {
    this.isLoading = true;

    this.groupService.getGroup(id).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.currentGroup = response.data;
          const data = { ...response.data };
          if (data.academic_year_id == null && data.academic_year && this.academicYears.length > 0) {
            const ay = this.academicYears.find(a => a.name === data.academic_year);
            if (ay) data.academic_year_id = ay.id;
          }
          this.groupForm.patchValue(data);
          this.loadBranches();
          this.groupForm.get('branch_id')?.disable({ emitEvent: false });
          this.isLoading = false;
        }
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.isLoading = false;
        this.router.navigate(['/groups']);
      }
    });
  }

  private loadBranches(): void {
    this.branchService.getBranchesForEdit(this.groupForm?.get('branch_id')?.value).subscribe({
      next: (response) => {
        if (response.success) {
          this.branches = response.data || [];
          if (!this.isEditMode && this.branches.length === 1 && !this.groupForm.get('branch_id')?.value) {
            this.groupForm.patchValue({ branch_id: this.branches[0].id }, { emitEvent: false });
          }
        }
      },
      error: () => {
      }
    });
  }

  onSubmit(): void {
    if (this.groupForm.invalid) {
      this.markFormGroupTouched(this.groupForm);
      this.errorHandler.showWarning('Please fill in all required fields');
      return;
    }

    this.isLoading = true;
    const formData = this.groupForm.getRawValue();

    const request = this.isEditMode && this.groupId
      ? this.groupService.updateGroup(this.groupId, formData)
      : this.groupService.createGroup(formData);

    request.subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.success) {
          this.errorHandler.showSuccess(
            this.isEditMode ? 'Group updated successfully' : 'Group created successfully'
          );
          this.router.navigate(['/groups']);
        }
      },
      error: (error) => {
        this.isLoading = false;
        this.errorHandler.showError(error);
      }
    });
  }

  onCancel(): void {
    this.router.navigate(['/groups']);
  }

  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.keys(formGroup.controls).forEach(key => {
      const control = formGroup.get(key);
      control?.markAsTouched();
    });
  }

  getErrorMessage(fieldName: string): string {
    const control = this.groupForm.get(fieldName);
    
    if (control?.hasError('required')) {
      return `${this.getFieldLabel(fieldName)} is required`;
    }
    
    if (control?.hasError('maxlength')) {
      return `${this.getFieldLabel(fieldName)} is too long`;
    }
    
    return '';
  }

  private getFieldLabel(fieldName: string): string {
    const labels: Record<string, string> = {
      branch_id: 'Branch',
      name: 'Group Name',
      code: 'Group Code',
      type: 'Group Type',
      academic_year_id: 'Academic Year'
    };
    return labels[fieldName] || fieldName;
  }
}

