import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Per-request loader behaviour, carried on HttpContext. */
export interface LoaderRequestOptions {
  /** Skip the global loader for this request (background / polling / autosuggest). */
  silent?: boolean;
  /** Caption to show instead of the method default. */
  message?: string;
}

export const GLOBAL_LOADER = new HttpContextToken<LoaderRequestOptions>(() => ({}));

/** HttpContext for a request that must not show the global loader. */
export function silentLoader(context: HttpContext = new HttpContext()): HttpContext {
  return context.set(GLOBAL_LOADER, { ...context.get(GLOBAL_LOADER), silent: true });
}

/** HttpContext for a request with a custom loader caption. */
export function loaderMessage(message: string, context: HttpContext = new HttpContext()): HttpContext {
  return context.set(GLOBAL_LOADER, { ...context.get(GLOBAL_LOADER), message });
}
