'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useLocale } from '@/features/i18n/LocaleProvider';
import { toIndonesianPath } from '@/features/i18n/locale';
import styles from '@/views/public-journey/entry.module.css';

const Prompt = createContext<() => void>(() => {});
export function useProfilePrompt() { return useContext(Prompt); }

export function ProfilePromptProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const path = toIndonesianPath(usePathname() ?? '/');
  const en = useLocale() === 'en';
  const close = () => setPending(false);
  return <Prompt.Provider value={() => setPending(true)}>
    {pending && !path.startsWith('/start') && <aside className={styles.profilePrompt} aria-label={en ? 'Profile' : 'Profil'}>
      <span>{en ? 'Your account is ready.' : 'Akun Anda sudah aktif.'}</span>
      <Link className="tr-link" href="/settings" onClick={close}>{en ? 'Complete your profile' : 'Lengkapi profil'}</Link>
      <button type="button" className="tr-link" onClick={close}>{en ? 'Later' : 'Nanti'}</button>
    </aside>}{children}
  </Prompt.Provider>;
}
