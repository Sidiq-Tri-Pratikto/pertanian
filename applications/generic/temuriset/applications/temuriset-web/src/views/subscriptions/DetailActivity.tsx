'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icon, type IconName } from '@/components/tr/Icon';
import type { Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import styles from '@/views/subscriptions/detail.module.css';

type MetricProps = {
  icon: IconName;
  label: string;
  count: number;
  description: string;
  meaning: string;
  locale: Locale;
  showInfo?: boolean;
};

function MetricPill({ icon, label, count, description, meaning, locale, showInfo = false }: MetricProps) {
  const tipId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  return (
    <div
      ref={ref}
      className={styles.activityItem}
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
      <button
        type="button"
        className={styles.activityTrigger}
        aria-describedby={tipId}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}>
        <Icon name={icon} size="small" />
        <strong>{count.toLocaleString(locale === 'id' ? 'id-ID' : 'en-GB')}</strong>
        <span>{label}</span>
        {showInfo && <Icon name="info" size="small" className={styles.activityInfo} />}
      </button>
      <span id={tipId} role="tooltip" className={styles.activityTip}>
        <strong>{description}</strong>
        <span>{meaning}</span>
      </span>
    </div>
  );
}

type StripProps = {
  locale: Locale;
  savedCount?: number;
  pitchingCount?: number;
  supportingCount?: number;
};

export function DetailActivity({ locale, savedCount = 0, pitchingCount = 0, supportingCount = 0 }: StripProps) {
  const messages = messagesFor(locale);
  const home = messages.homepage;
  return (
    <div className={styles.activity} role="group" aria-label={messages.teaser.activityLabel}>
      <MetricPill
        locale={locale}
        icon="bookmark"
        label={home.savedLabel}
        count={savedCount}
        description={home.savedBy(savedCount)}
        meaning={home.savedMeaning}
      />
      <MetricPill
        locale={locale}
        icon="chat"
        label={home.talksLabel}
        count={pitchingCount}
        description={pitchingCount === 0 ? home.noPitching : home.pitchingWith(pitchingCount)}
        meaning={home.pitchingMeaning}
      />
      <MetricPill
        locale={locale}
        icon="partner"
        label={home.backersLabel}
        count={supportingCount}
        description={supportingCount === 0 ? home.noSupport : home.supportedBy(supportingCount)}
        meaning={home.supportingMeaning}
        showInfo
      />
    </div>
  );
}
