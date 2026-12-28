import { Router } from '@angular/router';

/** Keep Imports and Promotions inside the Settings shell when opened from Settings. */
export function moduleBasePath(router: Router, module: 'promotions' | 'imports'): string {
  const url = (router.url || '').split('?')[0];
  return url.startsWith('/settings/') ? `/settings/${module}` : `/${module}`;
}
