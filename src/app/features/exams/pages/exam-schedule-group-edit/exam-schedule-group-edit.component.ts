import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { ExamScheduleService } from '../../services/exam-schedule.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-exam-schedule-group-edit',
  standalone: true,
  imports: [CommonModule, MaterialModule, ReactiveFormsModule],
  templateUrl: './exam-schedule-group-edit.component.html',
  styleUrls: ['./exam-schedule-group-edit.component.scss']
})
export class ExamScheduleGroupEditComponent implements OnInit {
  batchUuid?: string;
  loading = false;
  saving = false;
  examName = '';
  grade = '';
  section: string | null = null;
  form!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private examScheduleService: ExamScheduleService,
    private errorHandler: ErrorHandlerService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  get rows(): FormArray {
    return this.form.get('schedules') as FormArray;
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      schedules: this.fb.array([])
    });
    this.batchUuid = this.route.snapshot.paramMap.get('batchUuid') || undefined;
    if (!this.batchUuid) {
      this.goBack();
      return;
    }
    this.loadBatch(this.batchUuid);
  }

  loadBatch(batchUuid: string): void {
    this.loading = true;
    this.examScheduleService.getScheduleBatch(batchUuid).subscribe({
      next: response => {
        this.loading = false;
        const data = response.data;
        if (!data) {
          this.errorHandler.showError('Schedule group not found');
          this.goBack();
          return;
        }
        this.examName = data.schedules?.[0]?.exam?.name || '';
        this.grade = data.grade || '';
        this.section = data.section || null;
        this.rows.clear();
        (data.schedules || []).forEach(schedule => {
          this.rows.push(this.fb.group({
            id: [schedule.id],
            subject_name: [schedule.subject?.name || 'Subject'],
            exam_date: [this.toDateInput(schedule.exam_date), Validators.required],
            start_time: [this.toTimeInput(schedule.start_time), Validators.required],
            end_time: [this.toTimeInput(schedule.end_time), Validators.required],
            duration: [schedule.duration || ''],
            total_marks: [schedule.total_marks, [Validators.required, Validators.min(0)]],
            passing_marks: [schedule.passing_marks || ''],
            room_number: [schedule.room_number || ''],
            instructions: [schedule.instructions || '']
          }));
        });
      },
      error: error => {
        this.loading = false;
        this.errorHandler.showError(error);
        this.goBack();
      }
    });
  }

  onSubmit(): void {
    if (!this.batchUuid || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    const schedules = this.rows.getRawValue().map((row: any) => ({
      id: row.id,
      exam_date: row.exam_date,
      start_time: row.start_time,
      end_time: row.end_time,
      duration: row.duration || null,
      total_marks: row.total_marks,
      passing_marks: row.passing_marks || null,
      room_number: row.room_number || null,
      instructions: row.instructions || null
    }));
    this.examScheduleService.updateScheduleBatch(this.batchUuid, { schedules }).subscribe({
      next: response => {
        this.saving = false;
        if (response.success) {
          this.errorHandler.showSuccess('Schedule group updated');
          this.goBack();
        } else {
          this.errorHandler.showError(response.message || 'Could not update schedule group');
        }
      },
      error: error => {
        this.saving = false;
        this.errorHandler.showError(error);
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/exams'], { queryParams: { tab: 'schedules' } });
  }

  private toDateInput(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    return String(value).slice(0, 10);
  }

  private toTimeInput(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    return String(value).slice(0, 5);
  }
}
