import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ApiError } from '@/api/errors';
import { serverGet } from '@/api/server';
import type { MatchResult } from '@/features/discovery/model';
import { localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';
import type { PublicInvention } from '@/features/portfolio/model';
import { readPublicSearchParams } from '@/features/public-search/navigation';
import { validId } from '@/features/relationships/model';
import { getMe, personaOf } from '@/features/session';
import type { Teaser } from '@/features/subscriptions/api';
import { InvestorInventionView } from '@/views/subscriptions/InvestorInventionView';
import { TeaserView } from '@/views/subscriptions/TeaserView';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The summary, or null when the invention is not public: unknown, unpublished, archived, suspended or switched off. */
async function readTeaser(id: string): Promise<Teaser | null> {
  if (!validId(id)) return null;
  try {
    return await serverGet<Teaser>(`/api/v1/teasers/inventions/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHENTICATED' || error.code === 'FORBIDDEN')) {
      return null;
    }
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [locale, teaser] = await Promise.all([serverLocale(), readTeaser(id)]);
  if (!teaser) return { title: messagesFor(locale).teaser.unavailableTitle, robots: { index: false } };
  return {
    title: teaser.title,
    description: teaser.summary,
    // Search engines may list only pages the owner published; a summary shown only to investor emails stays out.
    robots: { index: Boolean(teaser.follow_enabled) },
    alternates: { languages: { id: `/temuan/${teaser.id}`, en: localHref('en', `/temuan/${teaser.id}`) } },
  };
}

/**
 * The public invention page (051): readable signed out, upgraded automatically to the richer
 * investor due-diligence brief when a signed-in investor views it. `/en/inventions/{id}` is the English route.
 */
export default async function PublicInventionPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [locale, teaser, session, resolvedSearch] = await Promise.all([
    serverLocale(),
    readTeaser(id),
    getMe().catch(() => null),
    searchParams,
  ]);
  if (!teaser) notFound();
  const search = readPublicSearchParams(resolvedSearch);

  if (session && personaOf(session) === 'mitra') {
    const path = `/api/v1/inventions/${encodeURIComponent(id)}` as const;
    const [publicView, savedItems, mandateFit] = await Promise.all([
      orNull(serverGet<PublicInvention>(`${path}/public`)),
      orNull(serverGet<{ subject_type: string; subject_id: string }[]>('/api/v1/saved-items')),
      orNull(serverGet<MatchResult[]>(`${path}/fit`)),
    ]);
    if (publicView && publicView.managing_party_id !== session.active_party_id) {
      const saved = Boolean(savedItems?.some((item) => item.subject_type === 'INVENTION' && item.subject_id === publicView.id));
      return (
        <InvestorInventionView
          me={session}
          publicView={publicView}
          teaser={teaser}
          saved={saved}
          mandateFit={mandateFit ?? []}
          locale={locale}
          search={search}
        />
      );
    }
  }

  return <TeaserView teaser={teaser} locale={locale} search={search} />;
}
