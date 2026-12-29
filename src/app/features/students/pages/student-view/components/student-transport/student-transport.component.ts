import { Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../../../shared/modules/material/material.module';
import { Student } from '../../../../../../core/models/student.model';
import { StudentTransport } from '../../../../../../core/models/transport.model';
import { TransportService } from '../../../../../transport/services/transport.service';

@Component({
  selector: 'app-student-transport',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  templateUrl: './student-transport.component.html',
  styleUrls: ['./student-transport.component.scss']
})
export class StudentTransportComponent implements OnInit, OnChanges, OnDestroy {
  @Input() student?: Student;

  private transport = inject(TransportService);

  assignment: StudentTransport | null = null;
  tracking: Record<string, unknown> | null = null;
  isLoading = false;
  error = '';
  private poll?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.loadTransport();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['student'] && this.student?.user_id) {
      this.loadTransport();
    }
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  private loadTransport(): void {
    const userId = this.student?.user_id;
    this.stopPolling();
    this.assignment = null;
    this.tracking = null;
    this.error = '';

    if (!userId) {
      return;
    }

    this.isLoading = true;
    this.transport.getStudentAssignment(userId).subscribe({
      next: (response) => {
        this.assignment = (response.data as StudentTransport) ?? null;
        this.isLoading = false;
      },
      error: () => {
        this.assignment = null;
        this.error = '';
        this.isLoading = false;
      }
    });

    this.loadTracking(userId);
    this.poll = setInterval(() => this.loadTracking(userId), 8000);
  }

  private loadTracking(userId: string | number): void {
    this.transport.getStudentTracking(userId).subscribe({
      next: (response) => {
        this.tracking = (response.data as Record<string, unknown>) ?? null;
      },
      error: () => {
        this.tracking = null;
      }
    });
  }

  private stopPolling(): void {
    if (this.poll) {
      clearInterval(this.poll);
      this.poll = undefined;
    }
  }

  trackingValue(key: string): string {
    const value = this.tracking?.[key];
    return value == null || value === '' ? '—' : String(value);
  }
}
