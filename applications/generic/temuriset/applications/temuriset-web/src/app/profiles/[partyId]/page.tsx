import type { Metadata } from 'next';

import { ApiError } from '@/api/errors';
import { serverGet } from '@/api/server';
import { localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';
import { validId, type Profile } from '@/features/relationships/model';
import { getMe, personaOf } from '@/features/session';
import { PublicProfileView } from '@/views/relationships/PublicProfileView';

type Props = {
  params: Promise<{ partyId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function readProfile(partyId: string): Promise<Profile | null> {
  if (!validId(partyId)) return null;
  try {
    return await serverGet<Profile>(`/api/v1/profiles/${partyId}`);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { partyId } = await params;
  const [locale, profile] = await Promise.all([serverLocale(), readProfile(partyId)]);
  const words = messagesFor(locale).profile;
  if (!profile) return { title: words.notFoundTitle, robots: { index: false } };
  return {
    title: `${profile.name} · ${words.pageTitle}`,
    description: profile.cv?.headline || profile.bio || words.badge,
    alternates: { languages: { id: `/profiles/${profile.party_id}`, en: localHref('en', `/profiles/${profile.party_id}`) } },
  };
}

export default async function PublicProfilePage({ params, searchParams }: Props) {
  const { partyId } = await params;
  const [locale, profile, session, query] = await Promise.all([
    serverLocale(),
    readProfile(partyId),
    getMe().catch(() => null),
    searchParams,
  ]);
  const dari = Array.isArray(query.dari) ? query.dari[0] : query.dari;
  const investor = Boolean(session && personaOf(session) === 'mitra');
  return <PublicProfileView profile={profile} locale={locale} investor={investor} backHref={dari ?? null} />;
}
