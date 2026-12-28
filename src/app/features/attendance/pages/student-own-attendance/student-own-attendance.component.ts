import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AttendanceService } from '../../services/attendance.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';

@Component({
  selector: 'app-student-own-attendance',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My Attendance</h1>
      <p class="lead">Your attendance records for this academic year.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-grid" *ngIf="overview">
        <div class="own-stat"><div class="label">Attendance</div><div class="value">{{ overview.percentage }}%</div></div>
        <div class="own-stat"><div class="label">Present</div><div class="value">{{ overview.present }}</div></div>
        <div class="own-stat"><div class="label">Absent</div><div class="value">{{ overview.absent }}</div></div>
        <div class="own-stat"><div class="label">Days</div><div class="value">{{ overview.total_days }}</div></div>
      </div>
      <div class="own-card">
        <table class="own-table" *ngIf="records.length; else empty">
          <thead><tr><th>Date</th><th>Status</th><th>Remarks</th></tr></thead>
          <tbody>
            <tr *ngFor="let row of records">
              <td>{{ row.attendance_date || row.date }}</td>
              <td>{{ row.status }}</td>
              <td>{{ row.remarks || '—' }}</td>
            </tr>
          </tbody>
        </table>
        <ng-template #empty><p class="own-empty">No attendance records yet.</p></ng-template>
      </div>
    </section>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnAttendanceComponent implements OnInit {
  private attendance = inject(AttendanceService);
  private auth = inject(AuthService);
  overview: { percentage: number; present: number; absent: number; total_days: number } | null = null;
  records: any[] = [];
  error = '';

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.attendance.getStudentAttendanceOverview(userId).subscribe({
      next: response => {
        this.overview = response.data?.current_year ?? null;
      },
      error: () => {
        this.error = 'Could not load your attendance summary.';
      }
    });
    this.attendance.getStudentAttendance(userId).subscribe({
      next: response => {
        this.records = response.data?.data || (response.data as any) || [];
        if (!Array.isArray(this.records)) {
          this.records = [];
        }
      },
      error: () => {
        this.error = this.error || 'Could not load your attendance records.';
      }
    });
  }
}
