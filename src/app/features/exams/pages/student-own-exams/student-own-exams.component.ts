import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { HttpClient } from '@angular/common/http';
import { ExamScheduleService } from '../../services/exam-schedule.service';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-student-own-exams',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <div class="page-container">
      <mat-card class="view-header-card">
        <mat-card-content>
          <div class="view-header">
            <div class="view-avatar"><mat-icon class="avatar-icon">assessment</mat-icon></div>
            <div class="view-info">
              <h1 class="view-name">My Exams</h1>
              <div class="view-meta">
                <span><mat-icon>event</mat-icon>Upcoming exams, marks, and progress card</span>
              </div>
            </div>
          </div>
        </mat-card-content>
      </mat-card>

      <section class="own-page">
        <p class="own-error" *ngIf="error">{{ error }}</p>
        <div class="own-actions">
          <button mat-stroked-button color="primary" type="button" (click)="downloadProgressCard()" [disabled]="downloading">
            <mat-icon>picture_as_pdf</mat-icon>
            Download progress card PDF
          </button>
        </div>
        <div class="own-card">
          <h2>Upcoming exams</h2>
          <table class="own-table" *ngIf="upcoming.length; else noUpcoming">
            <thead><tr><th>Exam</th><th>Subject</th><th>Date</th><th>Time</th></tr></thead>
            <tbody>
              <tr *ngFor="let row of upcoming">
                <td>{{ row.exam?.name || 'Exam' }}</td>
                <td>{{ row.subject?.name || 'Subject' }}</td>
                <td>{{ row.exam_date }}</td>
                <td>{{ row.start_time }} – {{ row.end_time }}</td>
              </tr>
            </tbody>
          </table>
          <ng-template #noUpcoming><p class="own-empty">No upcoming exams.</p></ng-template>
        </div>
        <div class="own-card">
          <h2>Marks</h2>
          <table class="own-table" *ngIf="results.length; else noMarks">
            <thead><tr><th>Exam</th><th>Subject</th><th>Marks</th><th>Grade</th></tr></thead>
            <tbody>
              <tr *ngFor="let row of results">
                <td>{{ row.exam_name || 'Exam' }}</td>
                <td>{{ row.subject_name || 'Subject' }}</td>
                <td>{{ row.marks_obtained }} / {{ row.total_marks }}</td>
                <td>{{ row.grade || '—' }}</td>
              </tr>
            </tbody>
          </table>
          <ng-template #noMarks><p class="own-empty">No marks published yet.</p></ng-template>
        </div>
      </section>
    </div>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnExamsComponent implements OnInit {
  private schedules = inject(ExamScheduleService);
  private api = inject(ApiService);
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  upcoming: any[] = [];
  results: any[] = [];
  error = '';
  downloading = false;

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.schedules.getSchedules({ upcoming: true }).subscribe({
      next: response => {
        this.upcoming = response.data || [];
      },
      error: () => {
        this.error = 'Could not load upcoming exams.';
      }
    });
    this.api.get<any[]>(`/exam-marks/student/${userId}`).subscribe({
      next: response => {
        this.results = response.data || [];
      },
      error: () => {
        this.error = this.error || 'Could not load your marks.';
      }
    });
  }

  downloadProgressCard(): void {
    const userId = currentUserId(this.auth);
    if (!userId || this.downloading) {
      return;
    }
    this.downloading = true;
    this.http.get(`${environment.apiUrl}/students/${userId}/exam-progress-card.pdf`, {
      params: { scope: 'all' },
      responseType: 'blob'
    }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        this.downloading = false;
      },
      error: () => {
        this.error = 'Could not download your progress card.';
        this.downloading = false;
      }
    });
  }
}
