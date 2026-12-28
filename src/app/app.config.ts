import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { NavigationError, provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { academicYearInterceptor } from './core/interceptors/academic-year.interceptor';
import { loaderInterceptor } from './core/interceptors/loader.interceptor';
import { provideGlobalLoader } from './core/loader/loader.config';

const CHUNK_RELOAD_GUARD_KEY = '__angular_chunk_reload_at__';

function handleChunkNavigationError(navError: NavigationError): void {
  const err = navError?.error;
  const msg = String((err as { message?: string })?.message ?? err ?? '');
  const isStaleChunkError =
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /ChunkLoadError/i.test(msg);

  if (!isStaleChunkError || typeof window === 'undefined') {
    return;
  }

  try {
    const now = Date.now();
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
    // Guard against infinite reload loops if the network is genuinely down
    if (now - lastReload > 15_000) {
      sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
      const targetUrl = navError.url || window.location.pathname + window.location.search;
      window.location.assign(targetUrl);
    }
  } catch {
    window.location.reload();
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withNavigationErrorHandler(handleChunkNavigationError)),
    provideAnimationsAsync(),
    provideGlobalLoader(),
    provideHttpClient(
      // loaderInterceptor must stay first so silent() scopes are seen at subscribe time.
      withInterceptors([loaderInterceptor, authInterceptor, academicYearInterceptor, errorInterceptor])
    )
  ]
};
