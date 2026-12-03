/** What the start screen hands to the code screen, kept in this tab only and never in the address bar. */
export type PendingSignIn = {
  email: string;
  purpose: 'sign_up' | 'sign_in';
  display_name?: string;
  locale?: string;
  time_zone?: string;
  persona?: string;
  returnTo: string | null;
};

/** Return only to a local, browser-safe pathname, optionally including its query and anchor. */
export function safeReturn(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return Array.from(value).some(char => char.charCodeAt(0) < 32) ? null : value;
}

export function startPath(purpose: PendingSignIn['purpose'], returnTo: string | null, editEmail = false, emailCode = false): string {
  const params = new URLSearchParams();
  if (purpose === 'sign_in') params.set('masuk', '1');
  if (returnTo) params.set('kembali', returnTo);
  if (editEmail) params.set('ubah', '1');
  if (purpose === 'sign_in' && emailCode) params.set('metode', 'kode');
  return params.size ? `/start?${params}` : '/start';
}

const KEY = 'tr_masuk';

export function savePending(pending: PendingSignIn): void {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

/** The raw stored value, stable between renders so it can feed `useSyncExternalStore`. */
export function readPendingRaw(): string | null {
  return sessionStorage.getItem(KEY);
}

export function parsePending(raw: string | null): PendingSignIn | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    const pending = value as Partial<PendingSignIn> | null;
    if (
      typeof pending?.email !== 'string' ||
      !EMAIL_PATTERN.test(pending.email) ||
      (pending.purpose !== 'sign_up' && pending.purpose !== 'sign_in')
    ) {
      return null;
    }
    const { email, purpose, display_name, locale, time_zone, persona } = pending;
    if ([display_name, locale, time_zone, persona].some((field) => field != null && typeof field !== 'string')) {
      return null;
    }
    return { email, purpose, display_name, locale, time_zone, persona, returnTo: safeReturn(pending.returnTo) };
  } catch {
    return null;
  }
}

export function readPending(): PendingSignIn | null {
  return parsePending(readPendingRaw());
}

export function clearPending(): void {
  sessionStorage.removeItem(KEY);
}

/** The code request body: the profile is applied only when the code is verified. */
export function codeRequest(pending: PendingSignIn) {
  const { email, purpose, display_name, locale, time_zone, persona } = pending;
  return { email, purpose, display_name, locale, time_zone, persona };
}

export const TIME_ZONES = [
  { value: 'Asia/Jakarta', label: 'WIB · Asia/Jakarta' },
  { value: 'Asia/Makassar', label: 'WITA · Asia/Makassar' },
  { value: 'Asia/Jayapura', label: 'WIT · Asia/Jayapura' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore' },
  { value: 'Europe/London', label: 'Europe/London' },
  { value: 'UTC', label: 'UTC' },
];

export const LOCALES = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
];

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
