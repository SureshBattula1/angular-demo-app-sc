import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

function apiOrigin(): string {
  const configured = environment.apiUrl || '';
  if (configured.startsWith('http://') || configured.startsWith('https://')) {
    return new URL(configured).origin;
  }
  return window.location.origin;
}

function isPublicAuthPath(url: string): boolean {
  let path = '';
  try {
    path = new URL(url, window.location.origin).pathname.replace(/\/+$/, '');
  } catch {
    return false;
  }
  const publicPaths = ['/api/login', '/api/forgot-password', '/api/reset-password'];
  return publicPaths.some((publicPath) => path === publicPath || path.endsWith(publicPath));
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  const skipAuth = isPublicAuthPath(req.url);

  let requestOrigin = '';
  try {
    requestOrigin = new URL(req.url, window.location.origin).origin;
  } catch {
    return next(req);
  }

  const isFormData = req.body instanceof FormData;
  const sameApi = requestOrigin === apiOrigin();
  const sendToken = !!token && !skipAuth && sameApi;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (sendToken && token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return next(req.clone({
    setHeaders: headers,
    withCredentials: sameApi
  }));
};
