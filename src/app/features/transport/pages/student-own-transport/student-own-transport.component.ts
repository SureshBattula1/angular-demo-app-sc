import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TransportService } from '../../services/transport.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';
import { StudentTransport } from '../../../../core/models/transport.model';

@Component({
  selector: 'app-student-own-transport',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My Transport</h1>
      <p class="lead">Your bus assignment and live location.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-card" *ngIf="assignment">
        <h2>Assignment</h2>
        <div class="own-grid">
          <div class="own-stat"><div class="label">Route</div><div class="value">{{ assignment.route_name || assignment.route_number || '—' }}</div></div>
          <div class="own-stat"><div class="label">Vehicle</div><div class="value">{{ assignment.vehicle_number || '—' }}</div></div>
          <div class="own-stat"><div class="label">Pickup</div><div class="value">{{ assignment.pickup_stop_name || assignment.stop_name || '—' }}</div></div>
          <div class="own-stat"><div class="label">Drop</div><div class="value">{{ assignment.drop_stop_name || '—' }}</div></div>
        </div>
        <p>Driver: {{ assignment.driver_name || '—' }} {{ assignment.driver_phone || '' }}</p>
      </div>
      <div class="own-card">
        <h2>Live bus</h2>
        <p *ngIf="tracking">
          Status: {{ tracking.status || (tracking.is_running ? 'Running' : 'Idle') }}<br>
          Speed: {{ tracking.current_speed ?? '—' }} km/h<br>
          Latitude: {{ tracking.current_latitude ?? '—' }}<br>
          Longitude: {{ tracking.current_longitude ?? '—' }}<br>
          Next stop: {{ tracking.next_stop || tracking.current_stop || '—' }}
        </p>
        <p class="own-empty" *ngIf="!tracking && !error">Waiting for live bus coordinates.</p>
      </div>
    </section>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnTransportComponent implements OnInit, OnDestroy {
  private transport = inject(TransportService);
  private auth = inject(AuthService);
  assignment: StudentTransport | null = null;
  tracking: any = null;
  error = '';
  private poll?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.transport.getStudentAssignment(userId).subscribe({
      next: response => {
        this.assignment = (response.data as StudentTransport) ?? null;
      },
      error: () => {
        this.error = 'No transport assignment found for you.';
      }
    });
    this.loadTracking(userId);
    this.poll = setInterval(() => this.loadTracking(userId), 5000);
  }

  ngOnDestroy(): void {
    if (this.poll) {
      clearInterval(this.poll);
    }
  }

  private loadTracking(userId: string): void {
    this.transport.getStudentTracking(userId).subscribe({
      next: response => {
        this.tracking = response.data ?? null;
      },
      error: () => {
        if (!this.tracking) {
          this.error = this.error || 'Live bus tracking is unavailable right now.';
        }
      }
    });
  }
}
