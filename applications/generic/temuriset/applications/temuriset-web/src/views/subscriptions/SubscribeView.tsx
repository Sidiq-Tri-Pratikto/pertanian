'use client';

import Link from 'next/link';

import { Icon } from '@/components/tr/Icon';
import { useLocale, useMessages } from '@/features/i18n/LocaleProvider';
import { localHref } from '@/features/i18n/locale';
import { EmailExample } from '@/features/subscriptions/EmailExample';
import { PublicNav } from '@/views/public-journey/PublicNav';
import styles from './subscribe.module.css';

/**
 * Focused email-update guidance: guest email subscriptions follow individual innovations from their public pages,
 * while investors tracking new innovations broadly create an account.
 */
export function SubscribeView() {
  const page = useLocale();
  const messages = useMessages();
  const words = messages.subscribe;

  return (
    <div className={`tr-root ${styles.canvas}`}>
      <a className="tr-skip tr-link" href="#isi">{messages.homepage.skip}</a>
      <PublicNav locale={page} path={localHref(page, '/langganan')} />
      <main id="isi" className={styles.guide} tabIndex={-1}>
        <header className={styles.header}>
          <h1>{words.title}</h1>
          <p>{words.subtitle}</p>
        </header>
        <div className={styles.paths}>
          <section className={styles.card} aria-labelledby="ikuti-per-inovasi">
            <p className={styles.badge}>{words.perProductBadge}</p>
            <h2 id="ikuti-per-inovasi">{words.perProductTitle}</h2>
            <p className={styles.copy}>{words.perProductBody}</p>
            <EmailExample locale={page} kind="follow" />
            <div className={styles.actions}>
              <Link className="tr-btn tr-btn--primary" href={localHref(page, '/cari')}>
                <Icon name="catalogue" size="small" />{words.browseCatalogue}
              </Link>
            </div>
          </section>
          <section className={`${styles.card} ${styles.accountCard}`} aria-labelledby="pantau-akun-investor">
            <p className={styles.badge}>{words.accountBadge}</p>
            <h2 id="pantau-akun-investor">{words.accountTitle}</h2>
            <p className={styles.copy}>{words.accountBody}</p>
            <ul className={styles.benefits}>
              <li><Icon name="bulb" size="small" /><span>{words.benefitProgress}</span></li>
              <li><Icon name="partner" size="small" /><span>{words.benefitFit}</span></li>
              <li><Icon name="bookmark" size="small" /><span>{words.benefitSave}</span></li>
            </ul>
            <div className={styles.actions}>
              <Link className="tr-btn tr-btn--primary" href={localHref(page, '/start')}>
                {words.signUp}<Icon name="arrow" size="small" />
              </Link>
              <Link className="tr-link" href={localHref(page, '/start?masuk=1')}>
                {words.signIn}
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
