import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LeaveService } from '../../services/leave.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';

@Component({
  selector: 'app-student-own-leaves',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My Leaves</h1>
      <p class="lead">Leave requests recorded for you.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-card">
        <table class="own-table" *ngIf="leaves.length; else empty">
          <thead><tr><th>From</th><th>To</th><th>Type</th><th>Status</th><th>Reason</th></tr></thead>
          <tbody>
            <tr *ngFor="let leave of leaves">
              <td>{{ leave.start_date || leave.from_date }}</td>
              <td>{{ leave.end_date || leave.to_date }}</td>
              <td>{{ leave.leave_type || leave.type || '—' }}</td>
              <td>{{ leave.status }}</td>
              <td>{{ leave.reason || '—' }}</td>
            </tr>
          </tbody>
        </table>
        <ng-template #empty><p class="own-empty">No leave records yet.</p></ng-template>
      </div>
    </section>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnLeavesComponent implements OnInit {
  private leavesApi = inject(LeaveService);
  private auth = inject(AuthService);
  leaves: any[] = [];
  error = '';

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.leavesApi.getStudentLeaves(userId).subscribe({
      next: response => {
        const data = (response as any).data;
        this.leaves = Array.isArray(data) ? data : (data?.data || []);
      },
      error: () => {
        this.error = 'Could not load your leave records.';
      }
    });
  }
}
