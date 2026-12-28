import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { HolidayService } from '../../services/holiday.service';
import { EventService } from '../../../events/services/event.service';
import { Holiday } from '../../../../core/models/holiday.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-holiday-view',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  templateUrl: './holiday-view.component.html',
  styleUrls: ['./holiday-view.component.scss']
})
export class HolidayViewComponent implements OnInit {
  holiday: Holiday | null = null;
  loading = false;

  constructor(
    private holidayService: HolidayService,
    private eventService: EventService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.loadHoliday(params['id']);
      }
    });
  }

  loadHoliday(id: string | number): void {
    this.loading = true;
    const rawId = String(id);
    if (rawId.startsWith('event-')) {
      this.eventService.getEvent(rawId.replace('event-', '') as any).subscribe({
        next: (response) => {
          if (response.success && response.data) {
            this.holiday = this.holidayService.mapEventToHoliday(response.data);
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
    this.holidayService.getHoliday(id).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.holiday = response.data;
        }
        this.loading = false;
      },
      error: () => {
        this.errorHandler.showError('Failed to load holiday');
        this.loading = false;
      }
    });
  }

  onEdit(): void {
    if (this.holiday) {
      this.router.navigate(['/holidays/edit', this.holiday.id]);
    }
  }

  onDelete(): void {
    if (!this.holiday) return;
    const eventId = this.eventRecordId(this.holiday);
    if (confirm(`Are you sure you want to delete "${this.holiday.title}"?`)) {
      const request = eventId
        ? this.eventService.deleteEvent(eventId)
        : this.holidayService.deleteHoliday(this.holiday.id);
      request.subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess(eventId ? 'Event deleted successfully' : 'Holiday deleted successfully');
            this.router.navigate(['/holidays/calendar']);
          }
        },
        error: () => {
          this.errorHandler.showError(eventId ? 'Failed to delete event' : 'Failed to delete holiday');
        }
      });
    }
  }

  private eventRecordId(holiday: Holiday): string | null {
    const rawId = String(holiday.id || '');
    if (holiday.source === 'event' || rawId.startsWith('event-')) {
      return rawId.replace(/^event-/, '');
    }
    return null;
  }

  onBack(): void {
    this.router.navigate(['/holidays/calendar']);
  }

  canEdit(): boolean {
    if (!this.holiday) return false;
    const user = this.authService.currentUser();
    if (user?.role === 'SuperAdmin') return true;
    if (user?.role === 'BranchAdmin') {
      return String(this.holiday.branch_id) === String(user.branch_id);
    }
    return false;
  }

  canDelete(): boolean {
    const user = this.authService.currentUser();
    if (user?.role === 'SuperAdmin') return true;
    if (this.holiday && this.eventRecordId(this.holiday) && user?.role === 'BranchAdmin') {
      return String(this.holiday.branch_id) === String(user.branch_id);
    }
    return false;
  }
}

