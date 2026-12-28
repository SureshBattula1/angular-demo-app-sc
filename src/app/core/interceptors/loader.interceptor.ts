import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { GlobalLoadingService } from '../services/global-loading.service';
import { GLOBAL_LOADER_CONFIG } from '../loader/loader.config';
import { GLOBAL_LOADER } from '../loader/loader-context';

/**
 * Shows the global loader for every API call by default.
 * Must stay first in the interceptor chain: silent() scopes are detected synchronously at subscribe time.
 */
export const loaderInterceptor: HttpInterceptorFn = (req, next) => {
  const loader = inject(GlobalLoadingService);
  const config = inject(GLOBAL_LOADER_CONFIG);
  const options = req.context.get(GLOBAL_LOADER);

  const skip = !config.enabled
    || options.silent
    || loader.isSilentScope
    || config.silentUrlPatterns.some(pattern => pattern.test(req.url));
  if (skip) {
    return next(req);
  }

  const token = loader.begin(options.message ?? config.methodMessages[req.method] ?? config.defaultMessage);
  return next(req).pipe(finalize(() => loader.end(token)));
};
