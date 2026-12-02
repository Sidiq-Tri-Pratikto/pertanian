'use client';

import { rememberEmail } from '@/features/i18n/carry';
import { type Locale, rememberLocale, switchHref } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';

export function LanguageLink({ locale, path, emailToCarry }: { locale: Locale; path?: string; emailToCarry?: string }) {
  const nextLocale = locale === 'id' ? 'en' : 'id';
  const words = messagesFor(locale).shell;
  return (
    <a
      className="tr-langswitch tr-link"
      href={switchHref(locale, path ?? (locale === 'id' ? '/' : '/en'))}
      hrefLang={nextLocale}
      onClick={() => {
        if (emailToCarry !== undefined) rememberEmail(emailToCarry);
        rememberLocale(nextLocale);
      }}>
      {words.switchTo}
      <span className="tr-sr">{` ${words.switchName}`}</span>
    </a>
  );
}
