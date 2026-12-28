import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { ThemeService } from '../../../../core/services/theme.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  loginForm!: FormGroup;
  isLoading = false;
  hidePassword = true;
  returnUrl = '/dashboard';
  currentYear = new Date().getFullYear();
  statusMessage = '';
  captchaRequired = false;
  captchaImage = '';
  captchaId = '';
  captchaCode = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService,
    public themeService: ThemeService
  ) {}

  ngOnInit(): void {
    this.initForm();
    
    // Get return url from route parameters or default to '/dashboard'
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
    if (this.returnUrl.startsWith('/auth/')) {
      this.returnUrl = '/dashboard';
    }

    this.authService.whenReady().then(() => {
      if (this.authService.isLoggedIn()) {
        this.router.navigateByUrl(this.returnUrl);
      }
    });
  }

  private initForm(): void {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
      rememberMe: [false]
    });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.markFormGroupTouched(this.loginForm);
      return;
    }
    if (this.captchaRequired && this.captchaCode.trim() === '') {
      this.statusMessage = 'Enter the characters in the image before trying again.';
      return;
    }

    this.isLoading = true;
    this.statusMessage = '';
    const { email, password } = this.loginForm.value;

    this.authService.login({
      email,
      password,
      captcha_id: this.captchaId || undefined,
      captcha_code: this.captchaCode || undefined
    }).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.success && response.access_token) {
          this.errorHandler.showSuccess('Login successful! Welcome back.');
          if (response.user?.role === 'Driver') {
            this.router.navigate(['/transport/boarding']);
          } else {
            this.router.navigate([this.returnUrl]);
          }
          return;
        }
        this.statusMessage = response.message || 'Login failed';
      },
      error: (error: HttpErrorResponse) => this.handleFailure(error)
    });
  }

  private handleFailure(error: HttpErrorResponse): void {
    this.isLoading = false;
    const body = error?.error ?? {};
    this.statusMessage = body.message || 'Sign-in failed.';
    if (body.captcha_required) {
      this.captchaRequired = true;
      this.captchaImage = body.captcha_image || this.captchaImage;
      this.captchaId = body.captcha_id || this.captchaId;
      this.captchaCode = '';
    }
  }

  private markFormGroupTouched(formGroup: FormGroup): void {
    Object.keys(formGroup.controls).forEach(key => {
      const control = formGroup.get(key);
      control?.markAsTouched();

      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  getErrorMessage(fieldName: string): string {
    const control = this.loginForm.get(fieldName);
    
    if (control?.hasError('required')) {
      return `${this.getFieldLabel(fieldName)} is required`;
    }
    
    if (control?.hasError('email')) {
      return 'Please enter a valid email address';
    }
    
    if (control?.hasError('minlength')) {
      const minLength = control.errors?.['minlength'].requiredLength;
      return `${this.getFieldLabel(fieldName)} must be at least ${minLength} characters`;
    }
    
    return '';
  }

  private getFieldLabel(fieldName: string): string {
    const labels: Record<string, string> = {
      email: 'Email',
      password: 'Password'
    };
    return labels[fieldName] || fieldName;
  }

  navigateToForgotPassword(): void {
    this.router.navigate(['/auth/forgot-password']);
  }
}

