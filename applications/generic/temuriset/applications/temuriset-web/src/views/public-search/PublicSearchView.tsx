import Link from 'next/link';

import type { components } from '@/api/schema.generated';
import { Icon } from '@/components/tr/Icon';
import type { Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { publicInventionHref, publicSearchHref } from '@/features/public-search/navigation';
import { InnovationCard } from '@/views/homepage/InnovationCard';
import homeStyles from '@/views/homepage/homepage.module.css';
import { PublicNav } from '@/views/public-journey/PublicNav';
import { PublicSearchForm } from '@/views/public-search/PublicSearchForm';
import styles from '@/views/public-search/search.module.css';

export type SearchResult = components['schemas']['PublicInventionSearchResponse'] | { error: string; requestId: string | null };
export type CatalogueViewer = 'guest' | {
  actingPartyId: string;
  savedIds: string[] | null;
  matches: components['schemas']['HomepageMatchResponse'][];
} | null;
type Props = { locale: Locale; query: string; page: number; result: SearchResult; viewer: CatalogueViewer };

export function PublicSearchView({ locale, query, page, result, viewer }: Props) {
  const messages = messagesFor(locale);
  const words = messages.publicSearch;
  const state = { q: query, page };
  const current = publicSearchHref(locale, state);
  const investor = viewer && viewer !== 'guest' ? viewer : null;
  const matches = new Map(investor?.matches.map(match => [match.invention_id, match]));
  const hasMatch = !('error' in result) && result.items.some(({ id }) => matches.get(id)?.match_percentage != null);
  const hasPages = !('error' in result) && (page > 1 || result.has_more);
  const count = !('error' in result) && result.items.length > 0
    ? (hasPages ? words.page(page) : words.count(result.items.length))
    : null;
  return (
    <div className={`tr-root ${homeStyles.page}`}>
      <a className="tr-skip tr-link" href="#isi-pencarian">{messages.homepage.skip}</a>
      <PublicNav locale={locale} path={current} investor={Boolean(investor)} />
      <main id="isi-pencarian" tabIndex={-1} className={`${homeStyles.container} ${styles.catalogue}`}>
        <div className={styles.searchHeading}>
          <div>
            <h1>{words.title}</h1>
            {!query && count && <p className={styles.count}>{count}</p>}
          </div>
          <PublicSearchForm locale={locale} query={query} />
        </div>
        <section className={styles.results} aria-labelledby="daftar-hasil">
          {query ? (
            <div className={styles.resultsHeader}>
              <div>
                <h2 id="daftar-hasil">{words.resultsFor(query)}</h2>
                {count && <p className={styles.count}>{count}</p>}
              </div>
              <Link className={`tr-link ${styles.reset}`} href={publicSearchHref(locale)}>
                <Icon name="left" size="small" />{words.all}
              </Link>
            </div>
          ) : <h2 className="tr-sr" id="daftar-hasil">{words.all}</h2>}
          {'error' in result ? (
            <div className={styles.notice} role="alert">
              <Icon name="alert" />
              <h3>{words.unavailable}</h3>
              <p>{result.error}</p>
              {result.requestId && <p>{messages.clientErrors.reference(result.requestId)}</p>}
            </div>
          ) : result.items.length ? (
            <ul className={styles.gallery} role="list">
              {result.items.map(item => (
                <InnovationCard key={item.id} item={item} locale={locale} listHref={current}
                  detailHref={publicInventionHref(locale, item.id, state)} showBookmark={viewer !== null}
                  saved={investor?.savedIds?.includes(item.id) ?? null} actingPartyId={investor?.actingPartyId}
                  match={matches.get(item.id)} />
              ))}
            </ul>
          ) : (
            <div className={styles.notice}>
              <Icon name="search" />
              <h3>{page > 1 ? words.emptyPage : query ? words.noMatches : words.emptyCatalog}</h3>
              {query && page === 1 && <p>{words.tryAnother}</p>}
            </div>
          )}
          {investor && !('error' in result) && result.items.length > 0 && !hasMatch ? (
            <p className={homeStyles.fitNotice}>
              <span>{messages.homepage.noFit}</span>
              <Link className="tr-link" href="/opportunities">{messages.homepage.manageMandates}</Link>
            </p>
          ) : null}
          {hasPages && !('error' in result) && (
            <nav className={styles.pagination} aria-label={words.paging}>
              {page > 1 && <Link className="tr-btn tr-btn--secondary" href={publicSearchHref(locale, { ...state, page: page - 1 })} rel="prev"><Icon name="left" size="small" />{words.previous}</Link>}
              {result.has_more && <Link className="tr-btn tr-btn--secondary" href={publicSearchHref(locale, { ...state, page: page + 1 })} rel="next">{words.next}<Icon name="right" size="small" /></Link>}
            </nav>
          )}
        </section>
      </main>
    </div>
  );
}
