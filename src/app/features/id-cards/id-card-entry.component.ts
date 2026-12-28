import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { IdCardDeskComponent } from './id-card-desk.component';
import { StudentOwnIdCardComponent } from './student-own-id-card.component';

@Component({
  selector: 'app-id-card-entry',
  standalone: true,
  imports: [CommonModule, IdCardDeskComponent, StudentOwnIdCardComponent],
  template: `
    <app-student-own-id-card *ngIf="isStudent"></app-student-own-id-card>
    <app-id-card-desk *ngIf="!isStudent"></app-id-card-desk>
  `
})
export class IdCardEntryComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
