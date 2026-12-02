import { Icon } from '@/components/tr/Icon';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import styles from '@/views/public-search/search.module.css';

type Props = { locale: Locale; query?: string };

export function PublicSearchForm({ locale, query = '' }: Props) {
  const words = messagesFor(locale).publicSearch;
  return (
    <form className={styles.search} role="search" aria-label={words.label}
      action={localHref(locale, '/cari')} method="get">
      <label className={styles.field}>
        <Icon name="search" />
        <span className={styles.entry}>
          <span className={styles.prompt} aria-hidden="true">{words.label}</span>
          <input type="search" name="q" defaultValue={query} maxLength={160} placeholder=" "
            aria-label={words.label} enterKeyHint="search" />
        </span>
      </label>
      <button type="submit" className="tr-btn tr-btn--primary">{words.submit}</button>
    </form>
  );
}
