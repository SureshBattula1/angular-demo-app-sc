import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { BranchTransferService } from '../../services/branch-transfer.service';
import { BranchService } from '../../../branches/services/branch.service';
import { StudentCrudService } from '../../../students/services/student-crud.service';
import { TeacherService } from '../../../teachers/services/teacher.service';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-transfer-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  template: `
    <div class="page-container">
      <h1>New Branch Transfer</h1>
      <form [formGroup]="form" (ngSubmit)="submit()">
        <mat-form-field appearance="outline">
          <mat-label>Transfer type</mat-label>
          <mat-select formControlName="transfer_type" (selectionChange)="loadPeople()">
            <mat-option value="Student">Student</mat-option>
            <mat-option value="Teacher">Teacher</mat-option>
            <mat-option value="Staff">Staff</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>From campus</mat-label>
          <mat-select formControlName="from_branch_id" (selectionChange)="loadPeople()">
            <mat-option *ngFor="let branch of sourceBranches" [value]="branch.id">{{ branch.name }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>To campus</mat-label>
          <mat-select formControlName="to_branch_id">
            <mat-option *ngFor="let branch of destinationBranches" [value]="branch.id">{{ branch.name }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Person</mat-label>
          <mat-select formControlName="user_id">
            <mat-option *ngFor="let person of people" [value]="person.user_id">{{ person.label }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Transfer date</mat-label>
          <input matInput [matDatepicker]="transferPicker" formControlName="transfer_date">
          <mat-datepicker-toggle matSuffix [for]="transferPicker"></mat-datepicker-toggle>
          <mat-datepicker #transferPicker></mat-datepicker>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Reason</mat-label>
          <textarea matInput rows="3" formControlName="reason"></textarea>
        </mat-form-field>
        <div class="actions">
          <button mat-button type="button" (click)="router.navigate(['/branch-transfers'])">Cancel</button>
          <button mat-raised-button color="primary" type="submit" [disabled]="form.invalid || saving">Create Request</button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .page-container { padding: 24px; max-width: 720px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; }
  `]
})
export class TransferFormComponent implements OnInit {
  form!: FormGroup;
  sourceBranches: any[] = [];
  destinationBranches: any[] = [];
  people: { user_id: string | number; label: string }[] = [];
  saving = false;

  constructor(
    private fb: FormBuilder,
    public router: Router,
    private transferService: BranchTransferService,
    private branchService: BranchService,
    private studentService: StudentCrudService,
    private teacherService: TeacherService,
    private apiService: ApiService,
    private authService: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    const user = this.authService.currentUser();
    this.form = this.fb.group({
      transfer_type: ['Student', Validators.required],
      from_branch_id: [user?.branch_id || '', Validators.required],
      to_branch_id: ['', Validators.required],
      user_id: ['', Validators.required],
      transfer_date: [new Date(), Validators.required],
      reason: ['', Validators.required]
    });
    this.branchService.getBranches({ per_page: 100 }).subscribe({
      next: (response: any) => {
        this.sourceBranches = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        if (user?.role === 'BranchAdmin' && user.branch_id) {
          this.form.patchValue({ from_branch_id: user.branch_id });
          this.form.get('from_branch_id')?.disable();
        }
        this.loadPeople();
      }
    });
    this.apiService.get<any>('/branches', { per_page: 100, skip_permission_filter: true }).subscribe({
      next: (response: any) => {
        this.destinationBranches = Array.isArray(response.data) ? response.data : (response.data?.data || []);
      }
    });
  }

  loadPeople(): void {
    const type = this.form.get('transfer_type')?.value;
    const branchId = this.form.getRawValue().from_branch_id;
    this.people = [];
    if (!branchId) return;
    if (type === 'Student') {
      this.studentService.getStudents({ branch_id: branchId, per_page: 200 }).subscribe({
        next: (response: any) => {
          const items = Array.isArray(response.data) ? response.data : (response.data?.data || []);
          this.people = items.map((student: any) => ({
            user_id: student.user_id,
            label: `${student.first_name || student.user?.first_name || ''} ${student.last_name || student.user?.last_name || ''}`.trim()
          }));
        }
      });
      return;
    }
    this.teacherService.getTeachers({ branch_id: branchId, per_page: 200 }).subscribe({
      next: (response: any) => {
        const items = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        this.people = items
          .filter((teacher: any) => type === 'Teacher' ? true : teacher.role !== 'Teacher')
          .map((teacher: any) => ({
            user_id: teacher.user_id || teacher.user?.id,
            label: `${teacher.first_name || teacher.user?.first_name || ''} ${teacher.last_name || teacher.user?.last_name || ''}`.trim()
          }));
      }
    });
  }

  submit(): void {
    if (this.form.invalid) return;
    this.saving = true;
    const value = this.form.getRawValue();
    const transferDate = value.transfer_date instanceof Date
      ? value.transfer_date.toISOString().slice(0, 10)
      : value.transfer_date;
    this.transferService.createTransfer({
      ...value,
      transfer_date: transferDate
    }).subscribe({
      next: (response) => {
        this.saving = false;
        if (response.success) {
          this.errorHandler.showSuccess('Transfer request created');
          this.router.navigate(['/branch-transfers/view', response.data?.id]);
        }
      },
      error: (error) => {
        this.saving = false;
        this.errorHandler.handleError(error);
      }
    });
  }
}
