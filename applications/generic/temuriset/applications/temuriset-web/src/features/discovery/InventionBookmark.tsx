import Link from 'next/link';

import { Icon } from '@/components/tr/Icon';
import { SaveButton } from '@/features/discovery/SaveButton';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import { startPath } from '@/features/signIn';

type Props = {
  id: string;
  title: string;
  locale: Locale;
  returnTo: string;
  actingPartyId?: string;
  saved: boolean | null;
};

export function InventionBookmark({ id, title, locale, returnTo, actingPartyId, saved }: Props) {
  const signInHref = localHref(locale, startPath('sign_in', returnTo));
  if (actingPartyId) {
    return <SaveButton subjectType="INVENTION" subjectId={id} title={title} saved={saved}
      actingPartyId={actingPartyId} iconOnly signInHref={signInHref} />;
  }
  const label = `${messagesFor(locale).homepage.signInToSave} ${title}`;
  return (
    <Link className="tr-icon-btn" aria-label={label} title={label} href={signInHref}>
      <Icon name="bookmark" />
    </Link>
  );
}
