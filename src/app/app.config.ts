import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { academicYearInterceptor } from './core/interceptors/academic-year.interceptor';
import { loaderInterceptor } from './core/interceptors/loader.interceptor';
import { provideGlobalLoader } from './core/loader/loader.config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }), 
    provideRouter(routes),
    provideAnimationsAsync(),
    provideGlobalLoader(),
    provideHttpClient(
      // loaderInterceptor must stay first so silent() scopes are seen at subscribe time.
      withInterceptors([loaderInterceptor, authInterceptor, academicYearInterceptor, errorInterceptor])
    )
  ]
};
