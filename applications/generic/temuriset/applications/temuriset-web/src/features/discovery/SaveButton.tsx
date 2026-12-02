'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { ApiError } from '@/api/errors';
import { Button } from '@/components/tr/Button';
import { Icon } from '@/components/tr/Icon';
import { mark } from '@/features/discovery/api';
import { t } from '@/features/i18n/t';

type Props = {
  subjectType: string;
  subjectId: string;
  title: string;
  saved: boolean | null;
  actingPartyId: string;
  /** Words for the unsaved state, such as "Simpan inovasi". */
  label?: string;
  intent?: 'primary' | 'secondary';
  iconOnly?: boolean;
  signInHref?: string;
};

/** The server confirms the saved state and aggregate count for the active party after a change. */
export function SaveButton({ subjectType, subjectId, title, saved, actingPartyId, label = 'Simpan', intent, iconOnly, signInHref }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const pending = busy || refreshing;
  const action = saved === null ? t('Muat ulang simpanan') : saved ? t('Hapus dari simpanan') : t(label);
  const busyLabel = saved === null ? t('Memuat…') : saved ? t('Menghapus…') : t('Menyimpan');

  async function toggle() {
    setBusy(true);
    setFailed(false);
    try {
      if (saved !== null) await mark('saved-items', subjectType, subjectId, actingPartyId, !saved);
      startRefresh(() => router.refresh());
    } catch (error) {
      if (saved && error instanceof ApiError && error.code === 'NOT_FOUND') {
        // Another tab may already have removed this bookmark.
        startRefresh(() => router.refresh());
      } else if (signInHref && error instanceof ApiError && error.code === 'UNAUTHENTICATED') {
        router.push(signInHref);
      } else {
        setFailed(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {iconOnly ? (
        <button className="tr-icon-btn" type="button"
          aria-label={`${saved === null ? action : t(label)}: ${title}`}
          aria-pressed={saved ?? undefined} aria-disabled={pending || undefined} aria-busy={pending || undefined}
          title={`${pending ? busyLabel : action}: ${title}`} onClick={() => { if (!pending) void toggle(); }}>
          {pending ? <span className="tr-spinner" aria-hidden="true" /> : <Icon name={saved === null ? 'refresh' : 'bookmark'} />}
        </button>
      ) : (
        <Button intent={intent} busy={pending} busyLabel={busyLabel} onClick={() => void toggle()}>
          {action}<span className="tr-sr">{`: ${title}`}</span>
        </Button>
      )}
      {failed ? (
        <span role="status" className="tr-muted tr-sys-type-support">
          {saved ? t('Belum terhapus. Coba lagi.') : t('Belum tersimpan. Coba lagi.')}
        </span>
      ) : null}
    </>
  );
}
