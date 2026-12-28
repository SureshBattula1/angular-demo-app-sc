/** Metadata from GET /branches/accessible */
export interface BranchAccessMeta {
  can_select_branch?: boolean;
  user_branch_id?: number | null;
}

export function canShowBranchSelector(meta: BranchAccessMeta): boolean {
  return meta.can_select_branch === true;
}

export function isBranchSearchKey(key: string): boolean {
  return key === 'branch_id' || key === 'filter_branch_id';
}

/** Match a locked branch id to the option value used by the current dropdown. */
export function matchBranchOptionValue(
  lockedId: string | number | null | undefined,
  options: { value: unknown }[] = []
): unknown {
  if (lockedId !== null && lockedId !== undefined && String(lockedId).trim() !== '') {
    const match = options.find(option => String(option.value) === String(lockedId));
    if (match) {
      return match.value;
    }
  }

  if (options.length === 1) {
    return options[0].value;
  }

  if (lockedId === null || lockedId === undefined || String(lockedId).trim() === '') {
    return null;
  }

  return typeof options[0]?.value === 'number' ? Number(lockedId) : String(lockedId);
}

/**
 * Default branch for forms: locked users get their branch; selectors pick current or first listed.
 */
export function resolveDefaultBranchId(
  meta: BranchAccessMeta,
  branches: { id: string | number }[],
  current?: string | number | null
): string {
  if (canShowBranchSelector(meta)) {
    if (current !== null && current !== undefined && String(current).trim() !== '') {
      return String(current);
    }
    return branches[0] ? String(branches[0].id) : '';
  }

  const locked =
    meta.user_branch_id ??
    (branches.length === 1 ? branches[0]?.id : undefined) ??
    branches[0]?.id;

  return locked !== null && locked !== undefined ? String(locked) : '';
}
