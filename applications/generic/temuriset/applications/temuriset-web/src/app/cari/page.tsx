import type { Metadata } from 'next';

import { ApiError } from '@/api/errors';
import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';
import { readPublicMatches } from '@/features/discovery/readPublicMatches';
import { readSavedInventions } from '@/features/discovery/readSavedInventions';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';
import { readPublicSearchParams } from '@/features/public-search/navigation';
import { getMe, personaOf } from '@/features/session';
import { PublicSearchView, type CatalogueViewer } from '@/views/public-search/PublicSearchView';

type Params = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: messagesFor(await serverLocale()).publicSearch.title };
}

/** Both addresses read the public catalogue and preserve a shareable query and page. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, locale] = await Promise.all([searchParams, serverLocale()]);
  const { q: query, page } = readPublicSearchParams(params);
  const search = new URLSearchParams({ q: query, page: String(page) });
  const publicResults = serverGet<components['schemas']['PublicInventionSearchResponse']>(`/api/v1/teasers/inventions/search?${search}`).catch((cause: unknown) => {
    const error = ApiError.from(cause);
    const messages = messagesFor(locale).clientErrors;
    const message = error.code === 'NETWORK_UNREACHABLE' ? messages.unreachable
      : error.code === 'UNEXPECTED_RESPONSE' ? messages.unexpected : error.message;
    return { error: message, requestId: error.requestId };
  });
  const [result, session] = await Promise.all([publicResults, getMe().catch(() => undefined)]);
  let viewer: CatalogueViewer = session === null ? 'guest' : null;
  if (session && personaOf(session) === 'mitra' && 'items' in result) {
    const actingPartyId = session.active_party_id;
    const ids = result.items.map(item => item.id);
    const [savedIds, matches] = await Promise.all([
      readSavedInventions(actingPartyId, ids),
      readPublicMatches(actingPartyId, ids),
    ]);
    viewer = { actingPartyId, savedIds, matches };
  }
  return <PublicSearchView locale={locale} query={query} page={page} result={result} viewer={viewer} />;
}
