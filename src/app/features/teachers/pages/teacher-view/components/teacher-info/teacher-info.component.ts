import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../../../../../shared/modules/material/material.module';
import { Teacher } from '../../../../../../core/models/teacher.model';
import { UniversalAttachmentsComponent } from '../../../../../../shared/components/universal-attachments/universal-attachments.component';
import { SensitiveValueComponent } from '../../../../../../shared/components/sensitive-value/sensitive-value.component';
import { ProfileVisibilityService } from '../../../../../../core/services/profile-visibility.service';

@Component({
  selector: 'app-teacher-info',
  standalone: true,
  imports: [CommonModule, MaterialModule, UniversalAttachmentsComponent, SensitiveValueComponent],
  templateUrl: './teacher-info.component.html',
  styleUrls: ['./teacher-info.component.scss']
})
export class TeacherInfoComponent {
  @Input() teacher!: Teacher;

  constructor(private visibility: ProfileVisibilityService) {}

  get ownTeacher(): boolean {
    return this.visibility.isOwnTeacher(this.teacher?.user_id);
  }

  get canSeePersonal(): boolean {
    return this.visibility.canSeeTeacherPersonal(this.ownTeacher);
  }

  get canSeeFinance(): boolean {
    return this.visibility.canSeeTeacherFinance(this.ownTeacher);
  }

  get canSeeIdentity(): boolean {
    return this.visibility.canSeeTeacherIdentity(this.ownTeacher);
  }

  getFullName(): string {
    if (!this.teacher) return '';
    const firstName = this.teacher.user?.first_name || this.teacher.first_name || '';
    const lastName = this.teacher.user?.last_name || this.teacher.last_name || '';
    return `${firstName} ${lastName}`.trim();
  }

  getAge(): number {
    if (!this.teacher?.date_of_birth) return 0;
    const today = new Date();
    const birthDate = new Date(this.teacher.date_of_birth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  }

  getYearsOfService(): number {
    if (!this.teacher?.joining_date) return 0;
    const today = new Date();
    const joiningDate = new Date(this.teacher.joining_date);
    let years = today.getFullYear() - joiningDate.getFullYear();
    const monthDiff = today.getMonth() - joiningDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < joiningDate.getDate())) {
      years--;
    }
    return years;
  }

  getCategoryColor(category: string): string {
    if (category === 'Teaching') return 'category-teaching';
    if (category === 'Account') return 'category-account';
    return 'category-staff';
  }
}

