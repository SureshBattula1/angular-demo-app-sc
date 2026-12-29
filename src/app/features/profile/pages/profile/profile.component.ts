import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { AuthService, User } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { MediaUrlService } from '../../../../core/services/media-url.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule, RouterModule],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit {
  user: User | null = null;
  isLoading = false;
  isSavingProfile = false;
  isChangingPassword = false;
  isEditMode = false;
  avatarFile: File | null = null;
  avatarPreview = '';
  avatarFailed = false;

  profileForm!: FormGroup;
  passwordForm!: FormGroup;

  hideCurrentPassword = true;
  hideNewPassword = true;
  hideConfirmPassword = true;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private errorHandler: ErrorHandlerService,
    private mediaUrl: MediaUrlService
  ) {}

  ngOnInit(): void {
    this.initForms();
    this.loadProfile();
  }

  get canEditAllFields(): boolean {
    const role = this.user?.role || this.authService.currentUser()?.role || '';
    return role === 'SuperAdmin' || role === 'BranchAdmin' || role === 'Admin';
  }

  get canEditProfile(): boolean {
    const role = this.user?.role || this.authService.currentUser()?.role || '';
    return role !== 'Student';
  }

  private initForms(): void {
    this.profileForm = this.fb.group({
      first_name: ['', [Validators.required, Validators.minLength(2), Validators.pattern(/^[a-zA-Z\s]+$/)]],
      last_name: ['', [Validators.required, Validators.minLength(2), Validators.pattern(/^[a-zA-Z\s]+$/)]],
      email: ['', [Validators.email]],
      phone: ['', [Validators.pattern(/^[0-9+\-\s()]*$/)]],
      mobile: ['', [Validators.pattern(/^[0-9+\-\s()]*$/)]],
      role: [{ value: '', disabled: true }],
      branch: [{ value: '', disabled: true }],
      status: [{ value: '', disabled: true }],
      last_login: [{ value: '', disabled: true }]
    });

    this.passwordForm = this.fb.group(
      {
        current_password: ['', Validators.required],
        password: [
          '',
          [
            Validators.required,
            Validators.minLength(8),
            Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/)
          ]
        ],
        password_confirmation: ['', Validators.required]
      },
      { validators: this.passwordMatchValidator }
    );
  }

  private passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password');
    const confirm = control.get('password_confirmation');
    if (!password || !confirm) {
      return null;
    }
    if (password.value !== confirm.value) {
      confirm.setErrors({ ...(confirm.errors || {}), passwordMismatch: true });
      return { passwordMismatch: true };
    }
    if (confirm.hasError('passwordMismatch')) {
      const { passwordMismatch: _passwordMismatch, ...rest } = confirm.errors || {};
      confirm.setErrors(Object.keys(rest).length ? rest : null);
    }
    return null;
  }

  loadProfile(): void {
    this.isLoading = true;
    this.authService.getCurrentUser().subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.user = response.data;
          this.avatarFailed = false;
          this.patchProfileForm(response.data);
        } else {
          this.user = this.authService.currentUser();
          if (this.user) {
            this.patchProfileForm(this.user);
          }
        }
        this.isLoading = false;
      },
      error: (error) => {
        this.user = this.authService.currentUser();
        if (this.user) {
          this.patchProfileForm(this.user);
        } else {
          this.errorHandler.handleError(error);
        }
        this.isLoading = false;
      }
    });
  }

  private patchProfileForm(user: User): void {
    this.profileForm.patchValue({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      phone: user.phone || '',
      mobile: user.mobile || '',
      role: this.getRoleLabel(),
      branch: this.getBranchName(),
      status: user.is_active ? 'Active' : 'Inactive',
      last_login: user.last_login ? new Date(user.last_login).toLocaleString() : 'Not available'
    });
    this.applyAdminFieldValidators();
  }

  private applyAdminFieldValidators(): void {
    const email = this.profileForm.get('email');
    if (!email) {
      return;
    }
    if (this.canEditAllFields) {
      email.setValidators([Validators.required, Validators.email]);
    } else {
      email.setValidators([Validators.email]);
    }
    email.updateValueAndValidity({ emitEvent: false });
  }

  enableEdit(): void {
    if (!this.canEditProfile) {
      return;
    }
    if (this.user) {
      this.patchProfileForm(this.user);
    }
    this.clearAvatarSelection();
    this.isEditMode = true;
  }

  cancelEdit(): void {
    if (this.user) {
      this.patchProfileForm(this.user);
    }
    this.clearAvatarSelection();
    this.profileForm.markAsPristine();
    this.isEditMode = false;
  }

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.avatarFile = file;
    this.avatarFailed = false;
    const reader = new FileReader();
    reader.onload = () => {
      this.avatarPreview = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  saveProfile(): void {
    this.applyAdminFieldValidators();
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.isSavingProfile = true;
    const firstName = this.profileForm.value.first_name?.trim();
    const lastName = this.profileForm.value.last_name?.trim();
    const phone = this.profileForm.value.phone?.trim() || '';
    const mobile = this.profileForm.value.mobile?.trim() || '';
    const email = this.profileForm.value.email?.trim();

    if (this.canEditAllFields && this.avatarFile) {
      const formData = new FormData();
      formData.append('first_name', firstName);
      formData.append('last_name', lastName);
      formData.append('phone', phone);
      formData.append('mobile', mobile);
      if (email) {
        formData.append('email', email);
      }
      formData.append('avatar', this.avatarFile);
      this.submitProfile(formData);
      return;
    }

    const payload: Partial<User> = {
      first_name: firstName,
      last_name: lastName,
      phone: phone || undefined
    };
    if (this.canEditAllFields) {
      payload.email = email;
      payload.mobile = mobile || undefined;
    }

    this.submitProfile(payload);
  }

  private submitProfile(payload: Partial<User> | FormData): void {
    this.authService.updateProfile(payload).subscribe({
      next: (response) => {
        if (response.success) {
          const updated = (response.user || response.data) as User | undefined;
          if (updated) {
            this.user = updated;
            this.avatarFailed = false;
            this.patchProfileForm(updated);
          } else {
            this.loadProfile();
          }
          this.clearAvatarSelection();
          this.isEditMode = false;
          this.errorHandler.showSuccess(response.message || 'Profile updated successfully');
        }
        this.isSavingProfile = false;
      },
      error: (error) => {
        this.errorHandler.handleError(error);
        this.isSavingProfile = false;
      }
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.isChangingPassword = true;
    const { current_password, password, password_confirmation } = this.passwordForm.value;

    this.authService.changePassword(current_password, password, password_confirmation).subscribe({
      next: (response) => {
        if (response.success) {
          this.passwordForm.reset();
          this.errorHandler.showSuccess(response.message || 'Password changed successfully');
        }
        this.isChangingPassword = false;
      },
      error: (error) => {
        this.errorHandler.handleError(error);
        this.isChangingPassword = false;
      }
    });
  }

  getFullName(): string {
    if (!this.user) {
      return '';
    }
    return this.user.full_name || `${this.user.first_name || ''} ${this.user.last_name || ''}`.trim();
  }

  getInitials(): string {
    if (!this.user?.first_name && !this.user?.last_name) {
      return 'U';
    }
    const first = this.user.first_name?.charAt(0)?.toUpperCase() || '';
    const last = this.user.last_name?.charAt(0)?.toUpperCase() || '';
    return `${first}${last}` || 'U';
  }

  getAvatarUrl(): string {
    if (this.avatarFailed) {
      return '';
    }
    if (this.avatarPreview) {
      return this.avatarPreview;
    }
    return this.mediaUrl.resolve(this.user?.avatar);
  }

  onAvatarError(): void {
    this.avatarFailed = true;
  }

  getBranchName(): string {
    const branch = this.user?.branch as { name?: string } | string | null | undefined;
    if (!branch) {
      return 'All branches';
    }
    if (typeof branch === 'string') {
      return branch;
    }
    return branch.name || 'N/A';
  }

  getRoleLabel(): string {
    const role = this.user?.role || '';
    const labels: Record<string, string> = {
      SuperAdmin: 'Super Admin',
      BranchAdmin: 'Branch Admin',
      Admin: 'Admin',
      Teacher: 'Teacher',
      Student: 'Student',
      Staff: 'Staff',
      Driver: 'Driver',
      Accountant: 'Accountant',
      Librarian: 'Librarian'
    };
    return labels[role] || role || 'N/A';
  }

  getProfileError(field: string): string {
    const control = this.profileForm.get(field);
    if (!control?.touched || !control.errors) {
      return '';
    }
    if (control.hasError('required')) {
      return 'This field is required';
    }
    if (control.hasError('email')) {
      return 'Enter a valid email address';
    }
    if (control.hasError('minlength')) {
      return 'Must be at least 2 characters';
    }
    if (control.hasError('pattern')) {
      return field === 'phone' || field === 'mobile' ? 'Enter a valid phone number' : 'Letters and spaces only';
    }
    return '';
  }

  getPasswordError(field: string): string {
    const control = this.passwordForm.get(field);
    if (!control?.touched || !control.errors) {
      return '';
    }
    if (control.hasError('required')) {
      return 'This field is required';
    }
    if (control.hasError('minlength')) {
      return 'Password must be at least 8 characters';
    }
    if (control.hasError('pattern')) {
      return 'Must include uppercase, lowercase, number, and special character';
    }
    if (control.hasError('passwordMismatch')) {
      return 'Passwords do not match';
    }
    return '';
  }

  private clearAvatarSelection(): void {
    this.avatarFile = null;
    this.avatarPreview = '';
    this.avatarFailed = false;
  }
}
