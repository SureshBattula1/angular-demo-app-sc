import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { AttendanceListComponent } from '../attendance-list/attendance-list.component';
import { StudentOwnAttendanceComponent } from '../student-own-attendance/student-own-attendance.component';

@Component({
  selector: 'app-attendance-entry',
  standalone: true,
  imports: [CommonModule, AttendanceListComponent, StudentOwnAttendanceComponent],
  template: `
    <app-student-own-attendance *ngIf="isStudent"></app-student-own-attendance>
    <app-attendance-list *ngIf="!isStudent"></app-attendance-list>
  `
})
export class AttendanceEntryComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
