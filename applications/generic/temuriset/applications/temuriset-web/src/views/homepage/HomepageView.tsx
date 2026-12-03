import Link from 'next/link';
import { Suspense, use } from 'react';

import type { components } from '@/api/schema.generated';
import { Icon } from '@/components/tr/Icon';
import { Logo } from '@/components/tr/Logo';
import { discoverHref } from '@/features/discovery/model';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { InnovationCard } from '@/views/homepage/InnovationCard';
import { LanguageLink } from '@/views/homepage/LanguageLink';
import styles from '@/views/homepage/homepage.module.css';

type PublicInvention = components['schemas']['PublicInventionCardResponse'];
type HomepageMatch = components['schemas']['HomepageMatchResponse'];
export type HomepageSpotlight = { items: PublicInvention[]; matches: HomepageMatch[]; savedIds: string[] | null } | { requestId: string | null };

type HomepageProps = { locale: Locale; spotlight: Promise<HomepageSpotlight>; investor?: boolean; actingPartyId?: string };

const SPOTLIGHT_ID = 'sorotan';

export function HomepageView({ locale, spotlight, investor = false, actingPartyId }: HomepageProps) {
  const messages = messagesFor(locale);
  const words = messages.homepage;
  const submitHref = localHref(locale, `/start?kembali=${encodeURIComponent('/inventions')}`);
  const discovery = discoverHref('inventions');
  const exploreHref = localHref(locale, '/cari');

  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi-homepage">{words.skip}</a>
      <header className={styles.header}>
        <div className={`${styles.container} ${styles.headerInner}`}>
          <Logo href={localHref(locale, '/')} />
          <nav aria-label={words.navigation} className={styles.nav}>
            <LanguageLink locale={locale} />
            <Link
              href={localHref(locale, investor ? discovery : '/start?masuk=1&kembali=%2F')}
              className={`tr-link ${styles.signIn}`}>
              {investor ? words.investorWorkspace : messages.start.signIn}
              <Icon name="arrow" size="small" />
            </Link>
          </nav>
        </div>
      </header>
      <main id="isi-homepage" tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="homepage-heading">
          <div className={`${styles.container} ${styles.heroInner}`}>
            <div className={styles.heroLead}>
              <h1 id="homepage-heading">{words.heading}{' '}<span>{words.headingAccent}</span></h1>
              <Link className={`tr-btn tr-btn--primary ${styles.catalogueLink}`} href={exploreHref}>
                <Icon name="catalogue" size="small" />{words.catalog}
              </Link>
            </div>
            <div className={styles.heroCopy}>
              {investor ? (
                <>
                  <p>{words.investorIntro}</p>
                  <a className={`tr-link ${styles.heroAction}`} href={`#${SPOTLIGHT_ID}`}>{words.explore}<Icon name="arrow" size="small" /></a>
                </>
              ) : (
                <>
                  <p className={styles.makerPrompt}>{words.makerPrompt}</p>
                  <p className={styles.hint}>{words.technologyOptional}</p>
                  <Link className={`tr-link ${styles.heroAction}`} href={submitHref}>{words.submit}<Icon name="arrow" size="small" /></Link>
                </>
              )}
            </div>
          </div>
        </section>
        <section id={SPOTLIGHT_ID} className={`${styles.container} ${styles.spotlight}`} aria-labelledby="monthly-stars">
          <header className={styles.spotlightHeading}>
            <Icon name="star" />
            <h2 id="monthly-stars" lang="en">{words.spotlight}</h2>
          </header>
          <Suspense fallback={<p className={styles.notice} role="status">{words.loading}</p>}>
            <Spotlight locale={locale} spotlight={spotlight} investor={investor} actingPartyId={actingPartyId} />
          </Suspense>
        </section>
      </main>
      {!investor && (
        <footer className={styles.footer}>
          <div className={`${styles.container} ${styles.footerInner}`}>
            <p>{words.news}</p>
            <Link className={`tr-link ${styles.textAction}`} href={localHref(locale, '/start')}>
              {words.subscribe}<Icon name="arrow" size="small" />
            </Link>
          </div>
        </footer>
      )}
    </div>
  );
}

function Spotlight({ locale, spotlight, investor, actingPartyId }: HomepageProps) {
  const state = use(spotlight);
  const messages = messagesFor(locale);
  const words = messages.homepage;
  if ('requestId' in state) {
    return <p className={styles.notice}>{words.unavailable}
      {state.requestId && <span className={styles.errorReference}>{messages.clientErrors.reference(state.requestId)}</span>}
    </p>;
  }
  if (!state.items.length) return <p className={styles.notice}>{words.empty}</p>;

  const matches = new Map(investor ? state.matches.map((match) => [match.invention_id, match]) : []);
  const hasMatch = state.items.some(({ id }) => matches.get(id)?.match_percentage != null);
  return (
    <>
      <p className={styles.rankingBasis}>{words.rankingBasis}</p>
      <ol className={styles.cards} role="list">
        {state.items.map(item => (
          <InnovationCard key={item.id} item={item} locale={locale} match={matches.get(item.id)}
            actingPartyId={investor ? actingPartyId : undefined} saved={state.savedIds?.includes(item.id) ?? null} />
        ))}
      </ol>
      {investor && !hasMatch ? (
        <p className={styles.fitNotice}>
          <span>{words.noFit}</span>
          <Link className="tr-link" href="/opportunities">{words.manageMandates}</Link>
        </p>
      ) : null}
    </>
  );
}
