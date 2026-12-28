import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { LeaveListComponent } from '../leave-list/leave-list.component';
import { StudentOwnLeavesComponent } from '../student-own-leaves/student-own-leaves.component';

@Component({
  selector: 'app-leave-entry',
  standalone: true,
  imports: [CommonModule, LeaveListComponent, StudentOwnLeavesComponent],
  template: `
    <app-student-own-leaves *ngIf="isStudent"></app-student-own-leaves>
    <app-leave-list *ngIf="!isStudent"></app-leave-list>
  `
})
export class LeaveEntryComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
