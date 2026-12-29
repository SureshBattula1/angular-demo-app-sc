import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { TransportService } from '../../services/transport.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';
import { StudentTransport } from '../../../../core/models/transport.model';

@Component({
  selector: 'app-student-own-transport',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <div class="page-container">
      <mat-card class="view-header-card">
        <mat-card-content>
          <div class="view-header">
            <div class="view-avatar"><mat-icon class="avatar-icon">directions_bus</mat-icon></div>
            <div class="view-info">
              <h1 class="view-name">My Transport</h1>
              <div class="view-meta">
                <span><mat-icon>alt_route</mat-icon>Bus assignment and live location</span>
              </div>
            </div>
          </div>
        </mat-card-content>
      </mat-card>

      <section class="own-page">
        <p class="own-error" *ngIf="error">{{ error }}</p>
        <div class="summary-section" *ngIf="assignment">
          <mat-card class="summary-card count-card">
            <mat-card-content>
              <div class="summary-icon"><mat-icon>alt_route</mat-icon></div>
              <div class="summary-details">
                <h3 class="summary-label">Route</h3>
                <p class="summary-value">{{ assignment.route_name || assignment.route_number || '—' }}</p>
              </div>
            </mat-card-content>
          </mat-card>
          <mat-card class="summary-card count-card">
            <mat-card-content>
              <div class="summary-icon"><mat-icon>directions_bus</mat-icon></div>
              <div class="summary-details">
                <h3 class="summary-label">Vehicle</h3>
                <p class="summary-value">{{ assignment.vehicle_number || '—' }}</p>
              </div>
            </mat-card-content>
          </mat-card>
        </div>
        <div class="own-card" *ngIf="assignment">
          <h2>Assignment</h2>
          <div class="own-detail-grid">
            <div class="own-detail-item"><span class="label">Pickup</span><div class="value">{{ assignment.pickup_stop_name || assignment.stop_name || '—' }}</div></div>
            <div class="own-detail-item"><span class="label">Drop</span><div class="value">{{ assignment.drop_stop_name || '—' }}</div></div>
            <div class="own-detail-item"><span class="label">Driver</span><div class="value">{{ assignment.driver_name || '—' }}</div></div>
            <div class="own-detail-item"><span class="label">Driver phone</span><div class="value">{{ assignment.driver_phone || '—' }}</div></div>
          </div>
        </div>
        <div class="own-card">
          <h2>Live bus</h2>
          <div class="own-detail-grid" *ngIf="tracking">
            <div class="own-detail-item"><span class="label">Status</span><div class="value">{{ tracking.status || (tracking.is_running ? 'Running' : 'Idle') }}</div></div>
            <div class="own-detail-item"><span class="label">Speed</span><div class="value">{{ tracking.current_speed ?? '—' }} km/h</div></div>
            <div class="own-detail-item"><span class="label">Next stop</span><div class="value">{{ tracking.next_stop || tracking.current_stop || '—' }}</div></div>
            <div class="own-detail-item"><span class="label">Latitude</span><div class="value">{{ tracking.current_latitude ?? '—' }}</div></div>
            <div class="own-detail-item"><span class="label">Longitude</span><div class="value">{{ tracking.current_longitude ?? '—' }}</div></div>
          </div>
          <p class="own-empty" *ngIf="!tracking && !error">Waiting for live bus coordinates.</p>
        </div>
      </section>
    </div>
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
