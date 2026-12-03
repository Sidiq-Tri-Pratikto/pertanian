import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import type { CapabilityManifest } from '@/api/client';
import { serverGet } from '@/api/server';
import { DemoPanel, type DemoAccount } from '@/features/demo/DemoPanel';
import { homeFor } from '@/features/persona';
import { getMe, personaOf, safeReturn, seededPersona } from '@/features/session';
import { startPath } from '@/features/signIn';
import { StartView } from '@/views/StartView';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messagesFor(await serverLocale()).meta.start };
}

type Props = { searchParams: Promise<{ masuk?: string; kembali?: string; ubah?: string; metode?: string }> };

export default async function StartPage({ searchParams }: Props) {
  const { masuk, kembali, ubah, metode } = await searchParams;
  const mode = masuk ? 'sign_in' : 'sign_up';
  const editEmail = ubah === '1';
  const emailCode = mode === 'sign_in' && (metode === 'kode' || editEmail);
  const returnTo = safeReturn(kembali);
  const me = await getMe();
  if (me) redirect(returnTo ?? homeFor(personaOf(me)));
  const demo = await demoAccounts();
  return (
    <StartView
      key={startPath(mode, returnTo, editEmail, emailCode)}
      emailCode={emailCode}
      persona={await seededPersona()}
      mode={mode}
      returnTo={returnTo}
      editEmail={editEmail}
      demo={demo ? <DemoPanel accounts={demo} returnTo={returnTo} /> : undefined}
    />
  );
}

/** Demo accounts when the manifest says this deployment runs the labelled demo; otherwise nothing. */
async function demoAccounts(): Promise<DemoAccount[] | null> {
  try {
    const manifest = await serverGet<CapabilityManifest>('/api/v1/capabilities');
    return manifest.demo ? await serverGet<DemoAccount[]>('/api/v1/demo/accounts') : null;
  } catch {
    return null;
  }
}
