/** Invoice module is unused in the current school app. Fees and Accounts cover finance. */
export const UNUSED_SCHOOL_MODULE_SLUGS = new Set(['invoices']);

export function isUnusedSchoolModule(value?: string | null): boolean {
  if (!value) {
    return false;
  }

  const normalized = value.trim().toLowerCase();
  return UNUSED_SCHOOL_MODULE_SLUGS.has(normalized) || normalized === 'invoice';
}
