import Link from 'next/link';

import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';
import { Logo } from '@/components/tr/Logo';
import { localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';
import { InnovationCard } from '@/views/homepage/InnovationCard';
import { LanguageLink } from '@/views/homepage/LanguageLink';
import styles from '@/views/homepage/homepage.module.css';

/** Initial public catalogue route backing the homepage CTA; expanded with search and paging in spec 062. */
export default async function PublicCataloguePlaceholderPage() {
  const locale = await serverLocale();
  const messages = messagesFor(locale);
  const words = messages.homepage;
  const result = await serverGet<components['schemas']['PublicInventionSearchResponse']>('/api/v1/teasers/inventions/search?page=1').catch(() => null);
  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi-katalog">{words.skip}</a>
      <header className={styles.header}>
        <div className={`${styles.container} ${styles.headerInner}`}>
          <Logo href={localHref(locale, '/')} />
          <nav aria-label={words.navigation} className={styles.nav}>
            <LanguageLink locale={locale} path="/cari" />
            <Link href={localHref(locale, '/')} className="tr-link">{locale === 'en' ? 'Home' : 'Beranda'}</Link>
          </nav>
        </div>
      </header>
      <main id="isi-katalog" tabIndex={-1} className={`${styles.container} ${styles.spotlight}`}>
        <h1>{words.catalog}</h1>
        {result?.items.length ? (
          <ul className={styles.cards} role="list">
            {result.items.map((item) => (
              <InnovationCard key={item.id} item={item} locale={locale} saved={null} />
            ))}
          </ul>
        ) : (
          <p className={styles.notice}>{result ? words.empty : words.unavailable}</p>
        )}
      </main>
    </div>
  );
}
