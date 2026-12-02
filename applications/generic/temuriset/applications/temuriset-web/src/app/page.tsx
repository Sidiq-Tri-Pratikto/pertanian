import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ApiError } from '@/api/errors';
import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';
import { readPublicMatches } from '@/features/discovery/readPublicMatches';
import { readSavedInventions } from '@/features/discovery/readSavedInventions';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';
import { homeFor } from '@/features/persona';
import { getMe, personaOf } from '@/features/session';
import { type HomepageSpotlight, HomepageView } from '@/views/homepage/HomepageView';

export async function generateMetadata(): Promise<Metadata> {
  return {
    description: messagesFor(await serverLocale()).homepage.intro,
    alternates: { languages: { id: '/', en: '/en' } },
  };
}

/** Investors and guests share the landing page. Inventors enter their workspace. */
export default async function RootPage() {
  const [locale, session] = await Promise.all([
    serverLocale(),
    getMe().catch((error: unknown) => {
      if (error instanceof ApiError) return error;
      throw error;
    }),
  ]);

  // An unavailable session check leaves only the public landing content visible.
  if (session instanceof ApiError) {
    return <HomepageView locale={locale} spotlight={Promise.resolve({ requestId: session.requestId })} />;
  }
  const investor = session !== null && personaOf(session) === 'mitra';
  if (session && !investor) redirect(homeFor(personaOf(session)));
  const actingPartyId = session?.active_party_id;
  return <HomepageView locale={locale} investor={investor} actingPartyId={actingPartyId} spotlight={readSpotlight(actingPartyId)} />;
}

async function readSpotlight(actingPartyId?: string): Promise<HomepageSpotlight> {
  try {
    const items = await serverGet<components['schemas']['PublicInventionCardResponse'][]>(
      '/api/v1/teasers/inventions?selection=monthly',
    );
    if (!actingPartyId) return { items, matches: [], savedIds: [] };
    const ids = items.map(item => item.id);
    const [matches, savedIds] = await Promise.all([
      readPublicMatches(actingPartyId, ids),
      readSavedInventions(actingPartyId, ids),
    ]);
    return { items, matches, savedIds };
  } catch (error) {
    return { requestId: ApiError.from(error).requestId };
  }
}
