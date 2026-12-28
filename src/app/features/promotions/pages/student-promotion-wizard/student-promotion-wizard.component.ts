import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDividerModule } from '@angular/material/divider';
import { PromotionService } from '../../services/promotion.service';
import { BranchService } from '../../../branches/services/branch.service';
import { GradeService } from '../../../grades/services/grade.service';
import { AcademicYearService, AcademicYear } from '../../../settings/services/academic-year.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { ApiService } from '../../../../core/services/api.service';
import { moduleBasePath } from '../../../../core/utils/settings-module-path.util';
import { Student } from '../../../../core/models/student.model';

@Component({
  selector: 'app-student-promotion-wizard',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    RouterModule,
    MatStepperModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatIconModule,
    MatProgressBarModule,
    MatTableModule,
    MatCheckboxModule,
    MatChipsModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatDividerModule
  ],
  templateUrl: './student-promotion-wizard.component.html',
  styleUrls: ['./student-promotion-wizard.component.scss']
})
export class StudentPromotionWizardComponent implements OnInit {
  @ViewChild('stepper') stepper!: MatStepper;

  contextForm!: FormGroup;

  branches: any[] = [];
  grades: any[] = [];
  sections: any[] = [];
  targetSections: any[] = [];
  academicYears: AcademicYear[] = [];

  loadingGrades = false;
  loadingSections = false;
  loadingTargetSections = false;
  loadingStudents = false;
  isValidating = false;
  isExecuting = false;

  allStudents: Student[] = [];
  filteredStudents: Student[] = [];
  selectedStudentIds = new Set<string | number>();
  studentSearchTerm = '';
  activeFilter: 'all' | 'eligible' | 'with_dues' = 'all';

  // Step 3 Preview State
  previewResults: any[] = [];
  previewSummary: any = null;
  studentSectionOverrides: Record<string | number, string> = {};
  studentDispositions: Record<string | number, 'Promote' | 'Retain'> = {};

  // Step 4 Execution Results
  executionResult: any = null;

  constructor(
    private fb: FormBuilder,
    private promotionService: PromotionService,
    private branchService: BranchService,
    private gradeService: GradeService,
    private academicYearService: AcademicYearService,
    public academicYearContext: AcademicYearContextService,
    private apiService: ApiService,
    private snackBar: MatSnackBar,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.initForm();
    this.loadBranches();
    this.loadAcademicYears();

    // Context changes
    this.contextForm.get('branch_id')?.valueChanges.subscribe(branchId => {
      if (branchId) {
        this.loadGrades(branchId);
      } else {
        this.grades = [];
        this.sections = [];
      }
    });

    this.contextForm.get('from_grade')?.valueChanges.subscribe(fromGrade => {
      const branchId = this.contextForm.get('branch_id')?.value;
      if (branchId && fromGrade) {
        this.loadSections(branchId, fromGrade);
        this.autoSuggestNextGrade(fromGrade);
      }
    });

    this.contextForm.get('to_grade')?.valueChanges.subscribe(toGrade => {
      const branchId = this.contextForm.get('branch_id')?.value;
      if (branchId && toGrade) {
        this.loadTargetSections(branchId, toGrade);
      }
    });

    // Handle deep-link query params if provided
    this.route.queryParams.subscribe(params => {
      if (params['branch_id']) {
        this.contextForm.patchValue({ branch_id: params['branch_id'] });
      }
      if (params['from_grade']) {
        this.contextForm.patchValue({ from_grade: params['from_grade'] });
      }
    });
  }

  initForm(): void {
    const currentYear = this.academicYearContext.selectedYear;

    this.contextForm = this.fb.group({
      branch_id: ['', Validators.required],
      from_academic_year_id: [currentYear?.id || '', Validators.required],
      from_grade: ['', Validators.required],
      from_section: [''],
      to_academic_year_id: ['', Validators.required],
      to_grade: ['', Validators.required],
      to_section: [''],
      promotion_mode: ['with_fees', Validators.required],
      check_eligibility: [false]
    });
  }

  loadBranches(): void {
    this.branchService.getBranches().subscribe({
      next: (branches: any) => {
        this.branches = Array.isArray(branches) ? branches : (branches?.data || []);
        if (this.branches.length === 1 && !this.contextForm.get('branch_id')?.value) {
          this.contextForm.patchValue({ branch_id: this.branches[0].id });
        }
      },
      error: () => this.snackBar.open('Failed to load branches', 'Close', { duration: 3000 })
    });
  }

  loadAcademicYears(): void {
    this.academicYearService.getList({ include_past: 1, per_page: 100 }).subscribe({
      next: (res: any) => {
        const years = res.data || res || [];
        this.academicYears = Array.isArray(years) ? years : [];

        const currentYear = this.academicYearContext.selectedYear;
        if (currentYear?.id) {
          this.contextForm.patchValue({ from_academic_year_id: currentYear.id });

          // Auto-select next academic year in sequence
          const idx = this.academicYears.findIndex(y => y.id === currentYear.id);
          if (idx >= 0 && idx + 1 < this.academicYears.length) {
            this.contextForm.patchValue({ to_academic_year_id: this.academicYears[idx + 1].id });
          }
        }
      }
    });
  }

  loadGrades(branchId: number): void {
    this.loadingGrades = true;
    this.gradeService.getGrades({ branch_id: branchId }).subscribe({
      next: (grades: any) => {
        this.grades = Array.isArray(grades) ? grades : (grades?.data || []);
        this.loadingGrades = false;
      },
      error: () => {
        this.loadingGrades = false;
        this.grades = [];
      }
    });
  }

  loadSections(branchId: number, grade: string): void {
    this.loadingSections = true;
    this.apiService.get(`/sections?branch_id=${branchId}&grade_level=${grade}`).subscribe({
      next: (response: any) => {
        this.sections = response.data?.data || response.data || response || [];
        this.loadingSections = false;
      },
      error: () => {
        this.loadingSections = false;
        this.sections = [];
      }
    });
  }

  loadTargetSections(branchId: number, grade: string): void {
    this.loadingTargetSections = true;
    this.apiService.get(`/sections?branch_id=${branchId}&grade_level=${grade}`).subscribe({
      next: (response: any) => {
        this.targetSections = response.data?.data || response.data || response || [];
        this.loadingTargetSections = false;
      },
      error: () => {
        this.loadingTargetSections = false;
        this.targetSections = [];
      }
    });
  }

  autoSuggestNextGrade(fromGrade: string): void {
    if (!this.grades || this.grades.length === 0) return;

    const currentIndex = this.grades.findIndex(g => {
      const gVal = (g.value || g.name || g).toString().toLowerCase();
      const fVal = fromGrade.toString().toLowerCase();
      return gVal === fVal;
    });

    if (currentIndex >= 0 && currentIndex + 1 < this.grades.length) {
      const nextGrade = this.grades[currentIndex + 1];
      const nextGradeVal = nextGrade.value || nextGrade.name || nextGrade;
      this.contextForm.patchValue({ to_grade: nextGradeVal });
    }
  }

  // --- Step 2: Student Selection ---
  fetchStudentsForContext(): void {
    const branchId = this.contextForm.get('branch_id')?.value;
    const grade = this.contextForm.get('from_grade')?.value;
    const section = this.contextForm.get('from_section')?.value;
    const academicYearId = this.contextForm.get('from_academic_year_id')?.value;

    if (!branchId || !grade) return;

    this.loadingStudents = true;
    this.allStudents = [];
    this.selectedStudentIds.clear();

    const params: any = {
      branch_id: branchId,
      grade: grade,
      status: 'Active',
      all_academic_years: true,
      per_page: 500
    };

    if (section) params.section = section;
    if (academicYearId) params.academic_year_id = academicYearId;

    this.apiService.get('/students', params).subscribe({
      next: (res: any) => {
        const list = res.data?.data || res.data || [];
        const rawList = Array.isArray(list) ? list : [];
        this.allStudents = rawList.map((s: any) => {
          const effectiveGrade = s.grade || s.current_grade || s.base_grade || grade || '';
          const effectiveSection = s.section || s.current_section || s.base_section || section || '';
          const gradeLabel = s.current_grade_label || s.grade_label || (effectiveGrade ? `Grade ${effectiveGrade}` : '');
          return {
            ...s,
            grade: effectiveGrade,
            section: effectiveSection,
            current_grade: effectiveGrade,
            current_section: effectiveSection,
            current_grade_label: gradeLabel
          };
        });
        this.filterStudents();

        // Default: select all active students
        this.selectAllStudents();
        this.loadingStudents = false;
      },
      error: () => {
        this.loadingStudents = false;
        this.snackBar.open('Failed to load students for this class', 'Close', { duration: 3000 });
      }
    });
  }

  filterStudents(): void {
    const search = this.studentSearchTerm.toLowerCase().trim();
    this.filteredStudents = this.allStudents.filter(student => {
      const name = `${student.first_name || student.user?.first_name || ''} ${student.last_name || student.user?.last_name || ''}`.toLowerCase();
      const adm = (student.admission_number || '').toLowerCase();
      const matchesSearch = !search || name.includes(search) || adm.includes(search);
      return matchesSearch;
    });
  }

  toggleStudentSelection(studentId: string | number): void {
    if (this.selectedStudentIds.has(studentId)) {
      this.selectedStudentIds.delete(studentId);
    } else {
      this.selectedStudentIds.add(studentId);
    }
  }

  selectAllStudents(): void {
    this.filteredStudents.forEach(s => this.selectedStudentIds.add(s.id));
  }

  deselectAllStudents(): void {
    this.selectedStudentIds.clear();
  }

  getSelectedCountInFiltered(): number {
    return this.filteredStudents.filter(s => this.selectedStudentIds.has(s.id)).length;
  }

  isAllSelected(): boolean {
    return this.filteredStudents.length > 0 && this.filteredStudents.every(s => this.selectedStudentIds.has(s.id));
  }

  isSomeSelected(): boolean {
    return this.selectedStudentIds.size > 0 && !this.isAllSelected();
  }

  // --- Step 3: Dry-Run Validation ---
  runDryRunValidation(): void {
    if (this.selectedStudentIds.size === 0) {
      this.snackBar.open('Please select at least one student to promote', 'Close', { duration: 3000 });
      return;
    }

    this.isValidating = true;
    const formVals = this.contextForm.value;

    const payload = {
      student_ids: Array.from(this.selectedStudentIds).map(id => String(id)),
      from_grade: formVals.from_grade,
      to_grade: formVals.to_grade,
      from_section: formVals.from_section || null,
      to_section: formVals.to_section || null,
      to_academic_year_id: formVals.to_academic_year_id
    };

    this.promotionService.previewPromotion(payload).subscribe({
      next: (res: any) => {
        const data = res.data || res;
        this.previewResults = data.previews || [];
        this.previewSummary = data.summary || {
          total_students: this.previewResults.length,
          total_pending_amount: data.total_fees_carry_forward || 0
        };

        // Initialize default dispositions and target sections
        this.studentSectionOverrides = {};
        this.studentDispositions = {};
        this.previewResults.forEach(item => {
          this.studentSectionOverrides[item.student_id] = formVals.to_section || item.from_section || '';
          this.studentDispositions[item.student_id] = 'Promote';
        });

        this.isValidating = false;
        this.stepper.next();
      },
      error: (err) => {
        this.isValidating = false;
        this.snackBar.open(err.error?.message || 'Failed to generate promotion preview', 'Close', { duration: 4000 });
      }
    });
  }

  setStudentDisposition(studentId: string | number, disposition: 'Promote' | 'Retain'): void {
    this.studentDispositions[studentId] = disposition;
  }

  setStudentSectionOverride(studentId: string | number, section: string): void {
    this.studentSectionOverrides[studentId] = section;
  }

  calculateTotalCarriedFees(): number {
    return this.previewResults.reduce((acc, curr) => {
      if (this.studentDispositions[curr.student_id] === 'Promote') {
        return acc + (curr.total_pending_amount || 0);
      }
      return acc;
    }, 0);
  }

  getPromoteCount(): number {
    return Object.values(this.studentDispositions).filter(d => d === 'Promote').length;
  }

  getRetainCount(): number {
    return Object.values(this.studentDispositions).filter(d => d === 'Retain').length;
  }

  // --- Step 4: Batch Execution ---
  executePromotionBatch(): void {
    this.isExecuting = true;
    const formVals = this.contextForm.value;

    const payload = {
      student_ids: Array.from(this.selectedStudentIds).map(id => String(id)),
      from_grade: formVals.from_grade,
      to_grade: formVals.to_grade,
      from_section: formVals.from_section || null,
      to_section: formVals.to_section || null,
      from_academic_year_id: formVals.from_academic_year_id,
      to_academic_year_id: formVals.to_academic_year_id,
      check_eligibility: formVals.check_eligibility,
      student_sections: this.studentSectionOverrides as any,
      student_dispositions: this.studentDispositions as any
    };

    this.promotionService.promoteStudentsWithFeeHandling(payload).subscribe({
      next: (res: any) => {
        this.isExecuting = false;
        this.executionResult = res.data || res;
        this.stepper.next(); // Navigate to success step
        this.snackBar.open(`Successfully executed promotion batch ${this.executionResult.batch_id}!`, 'Dismiss', { duration: 5000 });
      },
      error: (err) => {
        this.isExecuting = false;
        this.snackBar.open(err.error?.message || 'Failed to execute promotion batch', 'Close', { duration: 5000 });
      }
    });
  }

  viewBatchDetails(): void {
    if (this.executionResult?.batch_id) {
      this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/view`, this.executionResult.batch_id]);
    }
  }

  goToHistory(): void {
    this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/history`]);
  }

  resetWizard(): void {
    this.stepper.reset();
    this.selectedStudentIds.clear();
    this.previewResults = [];
    this.executionResult = null;
    this.initForm();
  }

  cancelWizard(): void {
    this.router.navigate([moduleBasePath(this.router, 'promotions')]);
  }

  getAcademicYearName(id: any): string {
    const yr = this.academicYears.find(y => String(y.id) === String(id));
    return yr ? yr.name : 'Unknown';
  }

  getSourceYearName(): string {
    return this.getAcademicYearName(this.contextForm.get('from_academic_year_id')?.value);
  }

  getTargetYearName(): string {
    return this.getAcademicYearName(this.contextForm.get('to_academic_year_id')?.value);
  }

  switchToTargetYearAndNavigate(): void {
    const toYearId = this.contextForm.get('to_academic_year_id')?.value;
    const targetYear = this.academicYears.find(y => String(y.id) === String(toYearId));
    if (targetYear) {
      this.academicYearContext.setSelected(targetYear);
    } else if (toYearId) {
      this.academicYearContext.loadYearById(toYearId);
    }
    const toGrade = this.contextForm.get('to_grade')?.value;
    this.router.navigate(['/students'], {
      queryParams: toGrade ? { grade: toGrade } : {}
    });
  }

  getBranchName(id: any): string {
    const br = this.branches.find(b => String(b.id) === String(id));
    return br ? br.name : 'Unknown';
  }
}
