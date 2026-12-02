import Link from 'next/link';

import { Icon } from '@/components/tr/Icon';
import { Logo } from '@/components/tr/Logo';
import { discoverHref } from '@/features/discovery/model';
import { localHref, type Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { LanguageLink } from '@/views/homepage/LanguageLink';
import styles from '@/views/homepage/homepage.module.css';

export function PublicNav({ locale, path, emailToCarry, investor = false }: { locale: Locale; path: string; emailToCarry?: string; investor?: boolean }) {
  const labels = messagesFor(locale);
  return (
    <header className={styles.header}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <Logo href={localHref(locale, '/')} />
        <nav aria-label={labels.homepage.navigation} className={styles.nav}>
          <LanguageLink locale={locale} path={path} emailToCarry={emailToCarry} />
          {investor ? (
            <Link href={localHref(locale, discoverHref('inventions'))} className={`tr-link ${styles.signIn}`}>
              {labels.homepage.investorWorkspace}
              <Icon name="arrow" size="small" />
            </Link>
          ) : (
            <Link className="tr-icon-btn" href={localHref(locale, '/')} aria-label={labels.publicSearch.home} title={labels.publicSearch.home}>
              <Icon name="home" />
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
