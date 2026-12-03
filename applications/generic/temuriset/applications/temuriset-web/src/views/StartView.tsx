'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';

import { send, type Me } from '@/api/client';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/tr/Button';
import { ChoiceGroup } from '@/components/tr/ChoiceGroup';
import { Disclosure } from '@/components/tr/Disclosure';
import { ErrorSummary } from '@/components/tr/ErrorSummary';
import { TextField } from '@/components/tr/TextField';
import { forgetPersona } from '@/features/actions';
import { carriedEmail, forgetEmail, subscribeNever } from '@/features/i18n/carry';
import { useLocale, useMessages } from '@/features/i18n/LocaleProvider';
import { localHref, rememberLocale } from '@/features/i18n/locale';
import type { Messages } from '@/features/i18n/messages';
import { homeFor, readPersona, type Persona } from '@/features/persona';
import { clearPending, codeRequest, EMAIL_PATTERN, parsePending, readPendingRaw, savePending, startPath, type PendingSignIn } from '@/features/signIn';
import { EntryShell } from '@/views/public-journey/EntryShell';
import styles from '@/views/public-journey/entry.module.css';

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  } catch {
    return 'Asia/Jakarta';
  }
}

function personaChoices(words: Messages['start']) {
  return [
    { value: 'inovator', label: words.personaInventor },
    { value: 'mitra', label: words.personaPartner },
  ];
}

type StartViewProps = {
  /** Pre-selected from the persona chosen before accounts existed. */
  persona: Persona | null;
  mode: 'sign_up' | 'sign_in';
  returnTo: string | null;
  editEmail?: boolean;
  emailCode?: boolean;
  /** The demo picker, when this deployment runs the labelled demo. */
  demo?: ReactNode;
};

type Errors = Partial<Record<'persona' | 'nama' | 'email' | 'password', string>>;

const FIELD_ID = { persona: 'persona-inovator', nama: 'nama', email: 'email', password: 'password' } as const;

/**
 * S01: choose how to use TemuRiset, say who you are and where to send the code. No organization or affiliation is
 * asked (UX-01). Every typed value stays after a failure (UX-09).
 */
export function StartView({ persona, mode, returnTo, editEmail = false, emailCode = false, demo }: StartViewProps) {
  const router = useRouter();
  const page = useLocale();
  const messages = useMessages();
  const words = messages.start;
  const signUp = mode === 'sign_up';
  const raw = useSyncExternalStore(subscribeNever, () => (editEmail ? readPendingRaw() : null), () => null);
  const pending = raw ? parsePending(raw) : null;
  const correction = pending?.purpose === mode && pending.returnTo === returnTo ? pending : null;
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? correction?.display_name ?? '';
  const [selectedPersona, setPersona] = useState<string | null>(null);
  const chosen = selectedPersona ?? readPersona(correction?.persona) ?? persona;
  const carried = useSyncExternalStore(subscribeNever, carriedEmail, () => '');
  const [typedEmail, setEmail] = useState<string | null>(null);
  const email = typedEmail ?? (carried || correction?.email || '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  function validate(chosen: string | null): Errors {
    const found: Errors = {};
    if (signUp && !name.trim()) found.nama = words.errorName;
    if (!EMAIL_PATTERN.test(email.trim())) found.email = words.errorEmail;
    if (signUp && !password) found.password = words.enterPassword;
    else if (signUp && (Array.from(password).length < 12 || Array.from(password).length > 128)) found.password = words.passwordHint;
    if (!signUp && !emailCode && !password) found.password = words.enterPassword;
    if (signUp && !chosen) found.persona = words.errorPersona;
    return found;
  }

  function clearError(field: keyof Errors) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validate(chosen);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) {
      setAttempt((count) => count + 1);
      return;
    }
    const pending: PendingSignIn = signUp
      ? {
          email: email.trim(),
          purpose: 'sign_up',
          display_name: name.trim(),
          persona: chosen ?? 'inovator',
          returnTo,
          locale: correction?.locale ?? page,
          time_zone: correction?.time_zone ?? browserTimeZone(),
        }
      : { email: email.trim(), purpose: 'sign_in', locale: page, returnTo };
    setBusy(true);
    try {
      if (!signUp && !emailCode) {
        const me = await send<Me>('POST', '/api/v1/auth/password', { email: pending.email, password });
        clearPending();
        forgetEmail();
        rememberLocale(page);
        await forgetPersona();
        router.replace(returnTo ?? homeFor(readPersona(me.account.persona) ?? 'inovator'));
        router.refresh();
        return;
      }
      await send('POST', '/api/v1/auth/code', signUp ? { ...codeRequest(pending), password } : codeRequest(pending));
      savePending(pending);
      forgetEmail();
      router.push(localHref(page, '/start/kode'));
    } catch (error) {
      const apiError = ApiError.from(error);
      const wait = apiError.recovery.retry_after_seconds;
      setFailure(wait ? `${apiError.message} ${words.retryIn(Math.ceil(wait / 60))}` : apiError.message);
      setAttempt((count) => count + 1);
      setBusy(false);
    }
  }

  // Switching between sign-up and sign-in keeps where the visitor was going.
  const otherMode = localHref(page, startPath(signUp ? 'sign_in' : 'sign_up', returnTo));
  const summary = Object.entries(errors).map(([field, message]) => ({ fieldId: FIELD_ID[field as keyof Errors], message }));

  return (
    <EntryShell
      step={signUp || emailCode ? 'email' : undefined}
      path={startPath(mode, returnTo, editEmail, emailCode)}
      emailToCarry={email}
      title={signUp ? words.titleSignUp : words.titleSignIn}
      subtitle={signUp ? words.subtitleSignUp : emailCode ? words.subtitleSignIn : words.passwordSignIn}>
      {summary.length || failure ? (
        <ErrorSummary errors={summary} focusKey={attempt}>
          {failure}
        </ErrorSummary>
      ) : null}
      <form onSubmit={submit} noValidate className={styles.form}>
        {signUp && (
          <TextField
            id="nama"
            label={words.name}
            value={name}
            onChange={(v) => { setName(v); clearError('nama'); }}
            error={errors.nama}
            autoComplete="name"
            maxLength={80}
            required
          />
        )}
        <TextField
          id="email"
          type="email"
          label={words.email}
          value={email}
          onChange={(v) => { setEmail(v); clearError('email'); }}
          error={errors.email}
          autoComplete="email"
          required
        />
        {(signUp || !emailCode) && (
          <TextField
            id="password"
            type="password"
            label={words.password}
            value={password}
            onChange={(v) => { setPassword(v); clearError('password'); }}
            error={errors.password}
            hint={signUp ? words.passwordHint : undefined}
            autoComplete={signUp ? 'new-password' : 'current-password'}
            required
          />
        )}
        {signUp && (
          <ChoiceGroup
            legend={words.personaLegend}
            name="persona"
            options={personaChoices(words)}
            value={chosen ?? undefined}
            onChange={(v) => { setPersona(v); clearError('persona'); }}
            error={errors.persona}
            required
          />
        )}
        <Button type="submit" intent="primary" busy={busy} busyLabel={emailCode ? words.sending : words.working}>
          {signUp ? words.signUp : emailCode ? words.send : words.signIn}
        </Button>
      </form>
      <div className={styles.links}>
        {!signUp && (
          <Link className="tr-link" href={localHref(page, startPath('sign_in', returnTo, false, !emailCode))}>
            {emailCode ? words.usePassword : words.useCode}
          </Link>
        )}
        <p>
          {signUp ? words.haveAccount : words.noAccount}
          <Link className="tr-link" href={otherMode}>{signUp ? words.signIn : words.signUp}</Link>
        </p>
      </div>
      {demo ? <Disclosure label={messages.demo.title}>{demo}</Disclosure> : null}
    </EntryShell>
  );
}
