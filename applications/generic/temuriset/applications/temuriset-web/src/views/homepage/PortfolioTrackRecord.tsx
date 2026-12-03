'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icon } from '@/components/tr/Icon';
import type { Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import styles from '@/views/homepage/trackRecord.module.css';

type Props = { count?: number | null; locale: Locale };

export function PortfolioTrackRecord({ count, locale }: Props) {
  const tipId = useId();
  const rootRef = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  if (count == null || count < 1) return null;
  const words = messagesFor(locale).homepage;
  return (
    <p
      ref={rootRef}
      className={styles.record}
      data-open={open || undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
        }
      }}>
      <Icon name="partner" size="small" />
      <span>{words.portfolioPartnerships(count)}</span>
      <button
        type="button"
        className={styles.infoButton}
        aria-label={words.portfolioInfoLabel}
        aria-describedby={tipId}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}>
        <Icon name="info" size="small" />
      </button>
      <span id={tipId} role="tooltip" className={styles.tip}>
        {words.portfolioMeaning}
      </span>
    </p>
  );
}
