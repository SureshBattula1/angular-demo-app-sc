/** Format a Date as local YYYY-MM-DD. Avoids UTC shifts from toISOString(). */
export function toLocalDateParam(value: Date | string | null | undefined): string {
  if (!value) {
    return '';
  }

  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) {
      return match[1];
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Inclusive start-to-end check using calendar dates, not Date object times. */
export function isDateInInclusiveRange(
  value: Date | string | null | undefined,
  start: Date | string | null | undefined,
  end: Date | string | null | undefined
): boolean {
  const dateKey = toLocalDateParam(typeof value === 'string' ? value.slice(0, 10) : value);
  if (!dateKey) {
    return false;
  }

  const startKey = toLocalDateParam(start);
  const endKey = toLocalDateParam(end);
  if (startKey && dateKey < startKey) {
    return false;
  }
  if (endKey && dateKey > endKey) {
    return false;
  }
  return true;
}

export function hasCompleteDateRange(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined
): boolean {
  const startKey = toLocalDateParam(start);
  const endKey = toLocalDateParam(end);
  return !!startKey && !!endKey && startKey <= endKey;
}
