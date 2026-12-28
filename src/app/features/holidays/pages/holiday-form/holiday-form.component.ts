import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HolidayService } from '../../services/holiday.service';
import { EventService } from '../../../events/services/event.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { AcademicYearService, AcademicYear } from '../../../settings/services/academic-year.service';
import { BranchService } from '../../../branches/services/branch.service';
import { HolidayFormData } from '../../../../core/models/holiday.model';

@Component({
  selector: 'app-holiday-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './holiday-form.component.html',
  styleUrls: ['./holiday-form.component.scss']
})
export class HolidayFormComponent implements OnInit {
  holidayForm!: FormGroup;
  isEditMode = false;
  holidayId: string | null = null;
  isEventRecord = false;
  eventRecordId: string | null = null;
  loading = false;
  submitting = false;
  branches: any[] = [];
  loadingBranches = false;
  academicYears: AcademicYear[] = [];
  loadingAcademicYears = false;

  holidayTypes = [
    { value: 'National', label: 'National Holiday', color: '#FF5733' },
    { value: 'State', label: 'State Holiday', color: '#FFA500' },
    { value: 'School', label: 'Campus Holiday', color: '#3498DB' },
    { value: 'Optional', label: 'Optional Holiday', color: '#9B59B6' },
    { value: 'Restricted', label: 'Restricted Holiday', color: '#95A5A6' },
    { value: 'Event', label: 'Event', color: '#16A085' }
  ];

  constructor(
    private fb: FormBuilder,
    private holidayService: HolidayService,
    private eventService: EventService,
    private authService: AuthService,
    private branchService: BranchService,
    private academicYearService: AcademicYearService,
    private router: Router,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService,
    private academicYearContext: AcademicYearContextService
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadBranches();
    this.loadAcademicYears();

    // Check if edit mode
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.holidayId = params['id'];
        this.isEditMode = true;
        this.loadHoliday();
      }
    });

    // Pre-fill date from query params (from calendar click)
    this.route.queryParams.subscribe(params => {
      if (params['date'] && !this.isEditMode) {
        this.holidayForm.patchValue({
          start_date: new Date(params['date']),
          end_date: new Date(params['date'])
        });
      }
    });
  }

  /**
   * Initialize form
   */
  initForm(): void {
    const user = this.authService.currentUser();
    
    const defaultYearId = this.academicYearContext?.selectedYearId ?? null;
    this.holidayForm = this.fb.group({
      branch_id: [null],
      title: ['', [Validators.required, Validators.maxLength(255)]],
      description: [''],
      start_date: ['', Validators.required],
      end_date: ['', Validators.required],
      type: ['School', Validators.required],
      color: ['#3498DB'],
      is_recurring: [false],
      academic_year_id: [defaultYearId],
      is_active: [true]
    });

    // Branch admin can only create for their branch
    if (user?.role === 'BranchAdmin') {
      this.holidayForm.patchValue({ branch_id: user.branch_id });
      this.holidayForm.get('branch_id')?.disable();
    }

    // Auto-update color when type changes
    this.holidayForm.get('type')?.valueChanges.subscribe(type => {
      const selected = this.holidayTypes.find(t => t.value === type);
      if (selected) {
        this.holidayForm.patchValue({ color: selected.color }, { emitEvent: false });
      }
    });
  }

  /**
   * Load academic years for dropdown
   */
  loadAcademicYears(): void {
    this.loadingAcademicYears = true;
    this.academicYearService.getList({ is_active: true }).subscribe({
      next: (response: any) => {
        if (response.success && response.data) {
          this.academicYears = response.data;
          if (!this.holidayForm?.get('academic_year_id')?.value && this.academicYears.length > 0) {
            const current = this.academicYears.find(ay => ay.is_current) ?? this.academicYears[0];
            this.holidayForm?.patchValue({ academic_year_id: current.id }, { emitEvent: false });
          }
        }
        this.loadingAcademicYears = false;
      },
      error: () => {
        this.loadingAcademicYears = false;
      }
    });
  }

  /**
   * Load branches
   */
  loadBranches(): void {
    this.loadingBranches = true;
    this.branchService.getBranchesForEdit(this.holidayForm?.get('branch_id')?.value).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.branches = response.data;
        }
        this.loadingBranches = false;
      },
      error: () => {
        this.loadingBranches = false;
      }
    });
  }

  /**
   * Load holiday for editing
   */
  loadHoliday(): void {
    if (!this.holidayId) return;

    this.loading = true;
    const rawId = String(this.holidayId);
    if (rawId.startsWith('event-')) {
      this.isEventRecord = true;
      this.eventRecordId = rawId.replace(/^event-/, '');
      this.eventService.getEvent(this.eventRecordId).subscribe({
        next: (response) => {
          if (response.success && response.data) {
            const event = response.data;
            const date = (event as any).event_date || event.start_date;
            this.holidayForm.patchValue({
              branch_id: event.branch_id,
              title: event.title,
              description: event.description,
              start_date: date ? new Date(date) : '',
              end_date: event.end_date ? new Date(event.end_date) : (date ? new Date(date) : ''),
              type: 'Event',
              color: '#16A085',
              is_recurring: false,
              is_active: event.is_active
            });
            this.holidayForm.get('type')?.disable({ emitEvent: false });
            this.loadBranches();
            this.holidayForm.get('branch_id')?.disable({ emitEvent: false });
          }
          this.loading = false;
        },
        error: () => {
          this.errorHandler.showError('Failed to load event');
          this.loading = false;
        }
      });
      return;
    }

    this.holidayService.getHoliday(this.holidayId).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          const holiday = response.data;
          this.holidayForm.patchValue({
            branch_id: holiday.branch_id,
            title: holiday.title,
            description: holiday.description,
            start_date: new Date(holiday.start_date),
            end_date: new Date(holiday.end_date),
            type: holiday.type,
            color: holiday.color,
            is_recurring: holiday.is_recurring,
            academic_year_id: holiday.academic_year_id ?? null,
            is_active: holiday.is_active
          });
          this.loadBranches();
          this.holidayForm.get('branch_id')?.disable({ emitEvent: false });
        }
        this.loading = false;
      },
      error: () => {
        this.errorHandler.showError('Failed to load holiday');
        this.loading = false;
      }
    });
  }

  /**
   * Submit form
   */
  onSubmit(): void {
    if (this.holidayForm.invalid) {
      this.errorHandler.showError('Please fill all required fields');
      return;
    }

    this.submitting = true;
    const formData = this.prepareFormData();

    if (this.isEventRecord && this.eventRecordId) {
      this.eventService.updateEvent(this.eventRecordId, {
        title: formData.title,
        description: formData.description,
        event_date: formData.start_date,
        is_active: formData.is_active
      }).subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess('Event updated successfully');
            this.router.navigate(['/holidays/calendar']);
          }
          this.submitting = false;
        },
        error: () => {
          this.errorHandler.showError('Failed to save event');
          this.submitting = false;
        }
      });
      return;
    }

    const request = this.isEditMode && this.holidayId
      ? this.holidayService.updateHoliday(this.holidayId, formData)
      : this.holidayService.createHoliday(formData);

    request.subscribe({
      next: (response) => {
        if (response.success) {
          const message = this.isEditMode 
            ? 'Holiday updated successfully'
            : 'Holiday created successfully';
          this.errorHandler.showSuccess(message);
          this.router.navigate(['/holidays/calendar']);
        }
        this.submitting = false;
      },
      error: () => {
        this.errorHandler.showError('Failed to save holiday');
        this.submitting = false;
      }
    });
  }

  /**
   * Prepare form data for submission
   */
  prepareFormData(): HolidayFormData {
    const formValue = this.holidayForm.getRawValue();
    
    return {
      branch_id: formValue.branch_id || null,
      title: formValue.title,
      description: formValue.description || '',
      start_date: this.formatDate(formValue.start_date),
      end_date: this.formatDate(formValue.end_date),
      type: formValue.type,
      color: formValue.color,
      is_recurring: formValue.is_recurring || false,
      academic_year_id: formValue.academic_year_id || null,
      is_active: formValue.is_active
    };
  }

  /**
   * Format date for API
   */
  formatDate(date: Date): string {
    if (!date) return '';
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Get duration in days
   */
  getDuration(): number {
    const start = this.holidayForm.get('start_date')?.value;
    const end = this.holidayForm.get('end_date')?.value;
    
    if (start && end) {
      const startDate = new Date(start);
      const endDate = new Date(end);
      const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      return diffDays;
    }
    
    return 0;
  }

  /**
   * Cancel and go back
   */
  onCancel(): void {
    this.router.navigate(['/holidays/calendar']);
  }

  /**
   * Get error message for form field
   */
  getErrorMessage(field: string): string {
    const control = this.holidayForm.get(field);
    
    if (control?.hasError('required')) {
      return 'This field is required';
    }
    
    if (control?.hasError('maxlength')) {
      return `Maximum length is ${control.errors?.['maxlength'].requiredLength} characters`;
    }
    
    return '';
  }

  /**
   * Check if user can access this form
   */
  canCreate(): boolean {
    const user = this.authService.currentUser();
    return user?.role === 'SuperAdmin' || user?.role === 'BranchAdmin';
  }
}

