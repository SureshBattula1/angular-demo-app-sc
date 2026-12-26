import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CompanyAuthService, CompanyLoginCredentials } from '../../services/company-auth.service';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

@Component({
  selector: 'app-company-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit {
  loginForm!: FormGroup;
  isLoading = false;
  errorMessage = '';
  hidePassword = true;
  currentYear = new Date().getFullYear();
  captchaRequired = false;
  captchaImage = '';
  captchaId = '';
  captchaCode = '';

  constructor(
    private fb: FormBuilder,
    private companyAuthService: CompanyAuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]]
    });

    this.companyAuthService.whenReady().then(() => {
      if (this.companyAuthService.checkAuth()) {
        this.router.navigate(['/company-portal/dashboard']);
      }
    });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      return;
    }
    if (this.captchaRequired && this.captchaCode.trim() === '') {
      this.errorMessage = 'Enter the characters in the image before trying again.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const credentials: CompanyLoginCredentials = {
      email: this.loginForm.value.email,
      password: this.loginForm.value.password,
      captcha_id: this.captchaId || undefined,
      captcha_code: this.captchaCode || undefined
    };

    this.companyAuthService.login(credentials).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.success && response.access_token) {
          this.router.navigate(['/company-portal/dashboard']);
          return;
        }
        this.errorMessage = response.message || 'Login failed';
      },
      error: (error) => {
        const body = error.error ?? {};
        this.errorMessage = body.message || 'An error occurred during login';
        if (body.captcha_required) {
          this.captchaRequired = true;
          this.captchaImage = body.captcha_image || '';
          this.captchaId = body.captcha_id || '';
          this.captchaCode = '';
        }
        this.isLoading = false;
      }
    });
  }

  togglePasswordVisibility(): void {
    this.hidePassword = !this.hidePassword;
  }
}

