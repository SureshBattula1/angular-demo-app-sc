import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../../../shared/modules/material/material.module';
import { Student } from '../../../../../../core/models/student.model';
import { UniversalAttachmentsComponent } from '../../../../../../shared/components/universal-attachments/universal-attachments.component';
import { SensitiveValueComponent } from '../../../../../../shared/components/sensitive-value/sensitive-value.component';
import { ProfileVisibilityService } from '../../../../../../core/services/profile-visibility.service';

@Component({
  selector: 'app-student-info',
  standalone: true,
  imports: [CommonModule, MaterialModule, UniversalAttachmentsComponent, SensitiveValueComponent],
  templateUrl: './student-info.component.html',
  styleUrls: ['./student-info.component.scss']
})
export class StudentInfoComponent {
  @Input() student?: Student;

  constructor(private visibility: ProfileVisibilityService) {}

  get ownStudent(): boolean {
    return this.visibility.isOwnStudent(this.student?.user_id);
  }

  get canSeeIncome(): boolean {
    return this.visibility.canSeeStudentIncome();
  }

  get canSeeIdentity(): boolean {
    return this.visibility.canSeeStudentIdentity(this.ownStudent);
  }

  get canSeeRemarks(): boolean {
    return this.visibility.canSeeStudentRemarks();
  }

  get isAdmin(): boolean {
    return this.visibility.isAdmin();
  }

  getFullName(): string {
    if (!this.student) return '';
    return `${this.student.first_name || ''} ${this.student.last_name || ''}`.trim();
  }

  getAge(): number {
    if (!this.student?.date_of_birth) return 0;
    const dob = new Date(this.student.date_of_birth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  }

  getGradeLabel(): string {
    if (!this.student) return 'N/A';
    return this.student.grade_label || `Grade ${this.student.grade}` || 'N/A';
  }

  /**
   * Format array fields for display
   */
  formatArrayField(value: any): string {
    if (!value) return 'N/A';
    if (Array.isArray(value)) {
      return value.length > 0 ? value.join(', ') : 'N/A';
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          return parsed.length > 0 ? parsed.join(', ') : 'N/A';
        }
      } catch {
        // Not JSON, return as is
      }
      return value;
    }
    return String(value);
  }
}
