'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

import { Icon } from '@/components/tr/Icon';
import { subscribeNever } from '@/features/i18n/carry';
import { localHref, type Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { publicSearchHref, readPublicSearchParams } from '@/features/public-search/navigation';
import { PublicNav } from '@/views/public-journey/PublicNav';
import styles from '@/views/subscriptions/detail.module.css';

const currentAddress = () => window.location.pathname + window.location.search;

/** Next's not-found view receives no route parameters. Retain the visitor's actual location for the language switch. */
export function UnavailableDetail({ locale }: { locale: Locale }) {
  const messages = messagesFor(locale);
  const words = messages.teaser;
  const address = useSyncExternalStore(subscribeNever, currentAddress, () => '');
  const query = new URLSearchParams(address.split('?')[1]);
  const catalogue = publicSearchHref(locale, readPublicSearchParams({ q: query.get('q') ?? '', page: query.get('page') ?? '' }));
  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi">{messages.homepage.skip}</a>
      <PublicNav locale={locale} path={address || catalogue} />
      <main id="isi" tabIndex={-1} className={styles.empty}>
        <span className={styles.sectionIcon}><Icon name="question" /></span>
        <h1>{words.unavailableHeading}</h1>
        <p>{words.unavailableBody}</p>
        <div className={styles.actions}>
          <Link className="tr-btn tr-btn--primary" href={catalogue}>{words.catalogue}</Link>
          <Link className={styles.secondary} href={localHref(locale, '/start')}>{words.unavailableAction}</Link>
        </div>
      </main>
    </div>
  );
}
