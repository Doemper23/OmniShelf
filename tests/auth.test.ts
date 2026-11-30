import { describe, expect, it } from 'vitest';
import { authErrorKey, checkPassword, initials, isValidEmail, isValidUsername, normalizeUsername } from '@/lib/authValidation';

describe('account validation', () => {
  it('validates emails', () => {
    expect(isValidEmail(' anna@example.com ')).toBe(true);
    expect(isValidEmail('anna@example')).toBe(false);
    expect(isValidEmail('anna example.com')).toBe(false);
  });

  it('requires 8+ chars with a letter and a number, and scores strength', () => {
    expect(checkPassword('').score).toBe(0);
    expect(checkPassword('abc')).toMatchObject({ ok: false, missing: ['length', 'number'] });
    expect(checkPassword('password1')).toMatchObject({ ok: true, score: 2 });
    expect(checkPassword('Longer-Passw0rd!').score).toBe(4);
  });

  it('normalises and validates usernames', () => {
    expect(normalizeUsername(' @Anna_K ')).toBe('anna_k');
    expect(isValidUsername('@Anna_K')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('anna.k')).toBe(false);
  });

  it('builds initials from name or email', () => {
    expect(initials('Anna Kovács')).toBe('AK');
    expect(initials(undefined, 'tamas.domotor@x.hu')).toBe('TD');
    expect(initials('Cher')).toBe('C');
  });

  it('maps Supabase auth errors to friendly keys', () => {
    expect(authErrorKey({ message: 'Invalid login credentials' })).toBe('invalidCredentials');
    expect(authErrorKey({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe('emailNotConfirmed');
    expect(authErrorKey({ message: 'User already registered' })).toBe('userExists');
    expect(authErrorKey({ status: 429, message: 'x' })).toBe('rateLimited');
    expect(authErrorKey({ code: 'same_password' })).toBe('samePassword');
    expect(authErrorKey(new Error('Failed to fetch'))).toBe('network');
    expect(authErrorKey({ message: 'weird' })).toBe('generic');
  });
});
