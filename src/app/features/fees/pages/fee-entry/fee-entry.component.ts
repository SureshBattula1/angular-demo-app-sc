import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { FeeListComponent } from '../fee-list/fee-list.component';
import { StudentOwnFeesComponent } from '../student-own-fees/student-own-fees.component';

@Component({
  selector: 'app-fee-entry',
  standalone: true,
  imports: [CommonModule, FeeListComponent, StudentOwnFeesComponent],
  template: `
    <app-student-own-fees *ngIf="isStudent"></app-student-own-fees>
    <app-fee-list *ngIf="!isStudent"></app-fee-list>
  `
})
export class FeeEntryComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
