import { AuthService } from '../services/auth.service';

/** Opaque hashid-safe string for the signed-in user. Never Number()/parseInt() ids. */
export function currentUserId(auth: AuthService): string {
  const id = auth.currentUser()?.id;
  return id === undefined || id === null ? '' : String(id);
}

export function isStudentRole(auth: AuthService): boolean {
  return auth.currentUser()?.role === 'Student';
}

export function sameRecordId(left: unknown, right: unknown): boolean {
  if (left === undefined || left === null || right === undefined || right === null) {
    return false;
  }
  return String(left) === String(right);
}
