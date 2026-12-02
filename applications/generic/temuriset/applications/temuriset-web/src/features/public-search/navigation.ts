import { type Locale, localHref } from '@/features/i18n/locale';

type SearchParams = Record<string, string | string[] | undefined>;
export type PublicSearchState = { q: string; page: number };

export function readPublicSearchParams(params: SearchParams = {}): PublicSearchState {
  const term = (Array.isArray(params.q) ? params.q[0] : params.q) ?? '';
  const rawPage = (Array.isArray(params.page) ? params.page[0] : params.page) ?? '';
  const page = /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  return {
    q: [...term.replaceAll('\0', '').trim()].slice(0, 160).join(''),
    page: page > 0 && page <= 2_147_483_647 ? page : 1,
  };
}

function catalogueQuery(state?: PublicSearchState): string {
  const search = new URLSearchParams();
  if (state?.q) search.set('q', state.q);
  if (state && state.page > 1) search.set('page', String(state.page));
  return search.size ? `?${search}` : '';
}

export function publicSearchHref(locale: Locale, state?: PublicSearchState): string {
  return localHref(locale, '/cari') + catalogueQuery(state);
}

export function publicInventionHref(locale: Locale, id: string, state?: PublicSearchState): string {
  return localHref(locale, `/temuan/${encodeURIComponent(id)}`) + catalogueQuery(state);
}
