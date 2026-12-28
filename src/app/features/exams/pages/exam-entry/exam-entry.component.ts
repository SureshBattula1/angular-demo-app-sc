import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { ExamListComponent } from '../exam-list/exam-list.component';
import { StudentOwnExamsComponent } from '../student-own-exams/student-own-exams.component';

@Component({
  selector: 'app-exam-entry',
  standalone: true,
  imports: [CommonModule, ExamListComponent, StudentOwnExamsComponent],
  template: `
    <app-student-own-exams *ngIf="isStudent"></app-student-own-exams>
    <app-exam-list *ngIf="!isStudent"></app-exam-list>
  `
})
export class ExamEntryComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
