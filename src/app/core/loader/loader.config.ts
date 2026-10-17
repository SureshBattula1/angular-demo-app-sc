import { InjectionToken, Provider } from '@angular/core';

/**
 * Global API loader settings. Override any field once in app.config via provideGlobalLoader().
 * Colours live in styles.css (--loader-*) so the theme stays the single source of truth.
 */
export interface GlobalLoaderConfig {
  /** Show the loader on every HTTP call unless the call opts out. */
  enabled: boolean;
  /** Calls faster than this never show the overlay (avoids flashing). */
  showDelayMs: number;
  /** Once visible, keep it at least this long (avoids flicker). */
  minVisibleMs: number;
  /** Fallback caption under the loader. */
  defaultMessage: string;
  /** Caption per HTTP method; falls back to defaultMessage. */
  methodMessages: Partial<Record<string, string>>;
  /** Endpoints that are always background work (polling, badges, autosuggest). */
  silentUrlPatterns: RegExp[];
}

export const DEFAULT_GLOBAL_LOADER_CONFIG: GlobalLoaderConfig = {
  enabled: true,
  showDelayMs: 250,
  minVisibleMs: 400,
  defaultMessage: 'Loading',
  methodMessages: {
    GET: 'Loading',
    POST: 'Saving',
    PUT: 'Updating',
    PATCH: 'Updating',
    DELETE: 'Deleting'
  },
  silentUrlPatterns: [
    /\/notifications\/unread-count(\?|$)/,
    /\/live-tracking(\?|$)/
  ]
};

export const GLOBAL_LOADER_CONFIG = new InjectionToken<GlobalLoaderConfig>('GLOBAL_LOADER_CONFIG', {
  providedIn: 'root',
  factory: () => DEFAULT_GLOBAL_LOADER_CONFIG
});

export function provideGlobalLoader(overrides: Partial<GlobalLoaderConfig> = {}): Provider {
  return {
    provide: GLOBAL_LOADER_CONFIG,
    useValue: {
      ...DEFAULT_GLOBAL_LOADER_CONFIG,
      ...overrides,
      methodMessages: { ...DEFAULT_GLOBAL_LOADER_CONFIG.methodMessages, ...overrides.methodMessages },
      silentUrlPatterns: [...DEFAULT_GLOBAL_LOADER_CONFIG.silentUrlPatterns, ...(overrides.silentUrlPatterns ?? [])]
    } satisfies GlobalLoaderConfig
  };
}
