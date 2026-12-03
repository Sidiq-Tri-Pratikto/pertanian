'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { send, type Me } from '@/api/client';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/tr/Button';
import { ErrorSummary } from '@/components/tr/ErrorSummary';
import { Icon } from '@/components/tr/Icon';
import { Status } from '@/components/tr/Status';
import { TextField } from '@/components/tr/TextField';
import { forgetPersona } from '@/features/actions';
import { useLocale, useMessages } from '@/features/i18n/LocaleProvider';
import { localHref, rememberLocale } from '@/features/i18n/locale';
import { homeFor, readPersona } from '@/features/persona';
import { useProfilePrompt } from '@/features/ProfilePrompt';
import { clearPending, codeRequest, parsePending, readPendingRaw, startPath } from '@/features/signIn';
import { EntryShell } from '@/views/public-journey/EntryShell';
import styles from '@/views/public-journey/entry.module.css';

function noSubscription() {
  return () => {};
}

/**
 * The code step of S01: where the code went, the code field, and a resend that respects the rate limit (FR-002).
 * A wrong code focuses the error summary, states the attempts left and keeps the typed code (UX-09).
 */
export function CodeView() {
  const router = useRouter();
  const promptProfile = useProfilePrompt();
  const verified = useRef(false);
  const page = useLocale();
  const messages = useMessages();
  const words = messages.code;
  // The hand-off lives in this tab's sessionStorage; the server renders nothing until the browser reads it.
  const raw = useSyncExternalStore(noSubscription, readPendingRaw, () => undefined);
  const pending = raw === undefined ? null : parsePending(raw);
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ message: string; resend: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (!verified.current && raw !== undefined && !parsePending(raw)) router.replace(localHref(page, '/start'));
  }, [raw, router, page]);

  if (!pending) return null;

  function fail(message: string, resend: boolean, field: string | null = null) {
    setResent(false);
    setFieldError(field);
    setFailure({ message, resend });
    setAttempt((count) => count + 1);
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy || !pending) return;
    if (!/^\d{6}$/.test(code.trim())) {
      fail(words.invalidFormat, false, words.invalidFormat);
      return;
    }
    setBusy('verify');
    setResent(false);
    try {
      const me = await send<Me>('POST', '/api/v1/auth/verify', { email: pending.email, code: code.trim() });
      await forgetPersona();
      verified.current = true;
      clearPending();
      rememberLocale(page);
      if (pending.purpose === 'sign_up') promptProfile();
      router.replace(pending.returnTo ?? homeFor(readPersona(me.account.persona) ?? 'inovator'));
      router.refresh();
    } catch (error) {
      const apiError = ApiError.from(error);
      setBusy(null);
      if (apiError.code === 'CODE_INVALID') {
        const left = words.wrong(apiError.attemptsLeft ?? 0);
        fail(left, apiError.attemptsLeft === 0, left);
      } else {
        fail(apiError.message, apiError.code === 'CODE_EXPIRED');
      }
    }
  }

  async function resend() {
    if (busy || !pending) return;
    setBusy('resend');
    setResent(false);
    try {
      await send('POST', '/api/v1/auth/code', { ...codeRequest(pending), resend: true });
      setFailure(null);
      setFieldError(null);
      setCode('');
      setResent(true);
    } catch (error) {
      const apiError = ApiError.from(error);
      const wait = apiError.recovery.retry_after_seconds;
      fail(wait ? `${apiError.message} ${words.resendIn(Math.ceil(wait / 60))}` : apiError.message, false);
    } finally {
      setBusy(null);
    }
  }

  return (
    <EntryShell
      step="code"
      path="/start/kode"
      title={words.title}
      subtitle={
        <>
          {words.sentTo}{' '}
          <span className={styles.recipient}>
            <strong>{pending.email}</strong>
            <Link
              className={styles.editEmail}
              href={localHref(page, startPath(pending.purpose, pending.returnTo, true))}
              aria-label={words.changeEmail}
              title={words.changeEmail}>
              <Icon name="edit" size="small" />
            </Link>
          </span>
        </>
      }>
      {failure ? (
        <ErrorSummary
          errors={fieldError ? [{ fieldId: 'kode', message: fieldError }] : []}
          focusKey={attempt}
          retry={failure.resend ? { label: words.resend, onClick: resend, busy: busy !== null } : undefined}>
          {fieldError ? null : failure.message}
        </ErrorSummary>
      ) : null}
      {resent ? <Status tone="success" label={words.resent} live /> : null}
      <form onSubmit={verify} noValidate className={styles.form}>
        <TextField
          id="kode"
          label={words.label}
          hint={words.hint}
          value={code}
          onChange={setCode}
          error={fieldError}
          maxLength={6}
          inputMode="numeric"
          autoComplete="one-time-code"
          required
        />
        <Button
          type="submit"
          intent="primary"
          busy={busy === 'verify'}
          busyLabel={words.checking}
          disabledReason={busy === 'resend' ? messages.start.sending : undefined}>
          {words.submit}
        </Button>
      </form>
      <div className={`${styles.links} ${styles.recovery}`}>
        {!failure?.resend && (
          <button
            type="button"
            className={`tr-link ${styles.resend}`}
            onClick={resend}
            disabled={busy !== null}
            aria-busy={busy === 'resend' || undefined}>
            <Icon name="refresh" size="small" />
            {words.resend}
          </button>
        )}
      </div>
    </EntryShell>
  );
}
