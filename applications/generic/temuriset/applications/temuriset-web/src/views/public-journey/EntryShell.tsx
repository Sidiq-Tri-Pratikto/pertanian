import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icon } from '@/components/tr/Icon';
import { useLocale, useMessages } from '@/features/i18n/LocaleProvider';
import { localHref } from '@/features/i18n/locale';
import { PublicNav } from '@/views/public-journey/PublicNav';
import styles from '@/views/public-journey/entry.module.css';

type Props = {
  step?: 'email' | 'code';
  path: string;
  title: string;
  subtitle: ReactNode;
  emailToCarry?: string;
  children: ReactNode;
};

export function EntryShell({ step, path, title, subtitle, emailToCarry, children }: Props) {
  const locale = useLocale();
  const words = useMessages();
  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi">{words.homepage.skip}</a>
      <PublicNav locale={locale} path={localHref(locale, path)} emailToCarry={emailToCarry} />
      <main id="isi" tabIndex={-1} className={styles.main}>
        <div className={styles.spread}>
          <div className={styles.photo}>
            <Link className={`tr-link ${styles.explore}`} href={localHref(locale, '/cari')} aria-label={words.homepage.catalog}>
              <Icon name="catalogue" size="small" /> {words.start.catalogue}
            </Link>
          </div>
          <div className={styles.content}>
            {step && <ol className={styles.steps} aria-label={words.start.steps}>
              <li aria-current={step === 'email' ? 'step' : undefined} title={words.start.email}>
                <span className={styles.stepIcon}><Icon name={step === 'email' ? 'mail' : 'check'} size="small" /></span>
                <span className="tr-sr">{words.start.email}</span>
              </li>
              <li aria-current={step === 'code' ? 'step' : undefined} title={words.start.verifyStep}>
                <span className={styles.stepIcon}><Icon name="shield" size="small" /></span>
                <span className="tr-sr">{words.start.verifyStep}</span>
              </li>
            </ol>}
            <header className={styles.heading}>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </header>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
