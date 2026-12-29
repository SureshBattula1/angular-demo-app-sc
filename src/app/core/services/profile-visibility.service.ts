import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class ProfileVisibilityService {
  constructor(private authService: AuthService) {}

  role(): string {
    return (this.authService.currentUser()?.role || '').replace(/[\s_-]/g, '').toLowerCase();
  }

  isAdmin(): boolean {
    return ['superadmin', 'branchadmin', 'admin'].includes(this.role());
  }

  isOwnStudent(studentUserId?: string | number | null): boolean {
    const user = this.authService.currentUser();
    if (!user || this.role() !== 'student' || studentUserId == null) {
      return false;
    }
    return String(studentUserId) === String(user.id);
  }

  isOwnTeacher(teacherUserId?: string | number | null): boolean {
    const user = this.authService.currentUser();
    if (!user || this.role() !== 'teacher' || teacherUserId == null) {
      return false;
    }
    return String(teacherUserId) === String(user.id);
  }

  canSeeStudentIncome(): boolean {
    return this.isAdmin();
  }

  canSeeStudentIdentity(ownStudent = false): boolean {
    return this.isAdmin() || (ownStudent && this.role() === 'student');
  }

  canSeeStudentRemarks(): boolean {
    return this.isAdmin();
  }

  canSeeTeacherFinance(ownTeacher = false): boolean {
    return this.isAdmin() || this.role() === 'accountant' || (ownTeacher && this.role() === 'teacher');
  }

  canSeeTeacherIdentity(ownTeacher = false): boolean {
    return this.isAdmin() || (ownTeacher && this.role() === 'teacher');
  }

  canSeeTeacherPersonal(ownTeacher = false): boolean {
    if (this.role() === 'accountant') {
      return false;
    }
    if (this.role() === 'teacher') {
      return ownTeacher;
    }
    return true;
  }

  canSeeTeacherHrTabs(ownTeacher = false): boolean {
    if (this.role() === 'teacher') {
      return ownTeacher;
    }
    return !['student', 'driver'].includes(this.role());
  }

  canOpenTeacherProfile(_teacherUserId?: string | number | null): boolean {
    if (this.role() === 'teacher') {
      return true;
    }
    return !['student', 'driver'].includes(this.role());
  }

  studentTabs(ownStudent = false): ('info' | 'attendance' | 'leaves' | 'exams' | 'fees' | 'transport' | 'library')[] {
    const tabs: ('info' | 'attendance' | 'leaves' | 'exams' | 'fees' | 'transport' | 'library')[] = ['info'];
    const role = this.role();
    if (ownStudent || ['teacher', 'staff', 'superadmin', 'branchadmin', 'admin'].includes(role)) {
      tabs.push('attendance', 'leaves', 'exams');
    }
    if (ownStudent || ['accountant', 'staff', 'superadmin', 'branchadmin', 'admin'].includes(role)) {
      tabs.push('fees');
    }
    if (ownStudent || ['staff', 'superadmin', 'branchadmin', 'admin'].includes(role)) {
      tabs.push('transport');
    }
    if (ownStudent || ['teacher', 'staff', 'superadmin', 'branchadmin', 'admin'].includes(role)) {
      tabs.push('library');
    }
    return [...new Set(tabs)];
  }
}
