/** Pure validation helpers for account forms (unit-tested). */

export const MIN_PASSWORD = 8;

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export interface PasswordCheck {
  /** 0 (empty) … 4 (strong). */
  score: 0 | 1 | 2 | 3 | 4;
  ok: boolean;
  missing: ('length' | 'letter' | 'number')[];
}

/** Minimum: 8+ characters with a letter and a number. Length, case mix and symbols raise the score. */
export function checkPassword(pw: string): PasswordCheck {
  const missing: PasswordCheck['missing'] = [];
  if (pw.length < MIN_PASSWORD) missing.push('length');
  if (!/[A-Za-z]/.test(pw)) missing.push('letter');
  if (!/\d/.test(pw)) missing.push('number');
  if (!pw) return { score: 0, ok: false, missing };
  let score = 1;
  if (!missing.length) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return { score: Math.min(4, score) as PasswordCheck['score'], ok: missing.length === 0, missing };
}

/** 3–24 characters: lowercase letters, digits, underscore. */
export function normalizeUsername(u: string): string {
  return u.trim().replace(/^@/, '').toLowerCase();
}
export function isValidUsername(u: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(normalizeUsername(u));
}

export function initials(name?: string | null, email?: string | null): string {
  const src = (name || email?.split('@')[0] || '?').trim();
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'userExists'
  | 'weakPassword'
  | 'rateLimited'
  | 'network'
  | 'samePassword'
  | 'generic';

/** Maps Supabase Auth error messages/codes to friendly, translatable keys. */
export function authErrorKey(err: unknown): AuthErrorKey {
  const e = err as { message?: string; code?: string; status?: number } | undefined;
  const text = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase();
  if (/invalid[_ ]login|invalid[_ ]credentials/.test(text)) return 'invalidCredentials';
  if (/email[_ ]not[_ ]confirmed/.test(text)) return 'emailNotConfirmed';
  if (/already registered|user[_ ]already[_ ]exists|email[_ ]exists/.test(text)) return 'userExists';
  if (/same[_ ]password|different from the old/.test(text)) return 'samePassword';
  if (/weak[_ ]password|password should/.test(text)) return 'weakPassword';
  if (/rate limit|too many|over_email_send_rate_limit/.test(text) || e?.status === 429) return 'rateLimited';
  if (/network|fetch|failed to fetch/.test(text)) return 'network';
  return 'generic';
}
