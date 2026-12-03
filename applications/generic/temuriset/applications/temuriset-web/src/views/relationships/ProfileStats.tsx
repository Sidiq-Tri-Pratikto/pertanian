'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icon, type IconName } from '@/components/tr/Icon';
import type { Locale } from '@/features/i18n/locale';
import { messagesFor } from '@/features/i18n/messages';
import type { ProfileStats as ProfileStatsData } from '@/features/relationships/model';
import styles from '@/views/relationships/profile.module.css';

type CardItem = {
  key: string;
  icon: IconName;
  value: number;
  label: string;
  sub: string;
  hint: string;
};

function StatCard({ item, locale, infoLabel }: { item: CardItem; locale: Locale; infoLabel: string }) {
  const tipId = useId();
  const ref = useRef<HTMLLIElement>(null);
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
    <li
      ref={ref}
      className={styles.statCard}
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
      <div className={styles.statTop}>
        <span className={styles.statIcon}><Icon name={item.icon} size="small" /></span>
        <button
          type="button"
          className={styles.statInfoBtn}
          aria-label={infoLabel}
          aria-describedby={tipId}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}>
          <Icon name="info" size="small" />
        </button>
      </div>
      <div>
        <p className={styles.statValue}>{item.value.toLocaleString(locale === 'id' ? 'id-ID' : 'en-GB')}</p>
        <p className={styles.statLabel}>{item.label}</p>
        <p className={styles.statSub}>{item.sub}</p>
      </div>
      <span id={tipId} role="tooltip" className={styles.statTip}>
        {item.hint}
      </span>
    </li>
  );
}

export function ProfileStats({ stats, locale }: { stats: ProfileStatsData; locale: Locale }) {
  const words = messagesFor(locale).profile;
  const publishedCount = stats.published_inventions_count ?? 0;
  const inTalkCount = stats.in_talk_inventions_count ?? 0;
  const activeTalks = stats.active_investor_talks_count ?? 0;
  const dealCount = stats.deal_count ?? 0;
  const supportingCount = stats.supporting_investors_count ?? 0;
  const savedCount = stats.total_saved_count ?? 0;

  const projectsSub = stats.tkt_min != null && stats.tkt_max != null
    ? words.tktRange(stats.tkt_min, stats.tkt_max)
    : words.projectsSubFallback;
  const inTalkSub = activeTalks > 0
    ? words.statInTalkSub(activeTalks)
    : words.statInTalkNone;
  const dealsSub = words.statDealsSub(supportingCount);

  const items: CardItem[] = [
    {
      key: 'projects',
      icon: 'bulb',
      value: publishedCount,
      label: words.statProjects,
      sub: projectsSub,
      hint: words.statProjectsHint,
    },
    {
      key: 'inTalk',
      icon: 'chat',
      value: inTalkCount,
      label: words.statInTalk,
      sub: inTalkSub,
      hint: words.statInTalkHint,
    },
    {
      key: 'deals',
      icon: 'partner',
      value: dealCount,
      label: words.statDeals,
      sub: dealsSub,
      hint: words.statDealsHint,
    },
    {
      key: 'saves',
      icon: 'bookmark',
      value: savedCount,
      label: words.statSaves,
      sub: words.statSavesSub,
      hint: words.statSavesHint,
    },
  ];

  return (
    <section aria-labelledby="statistik-inovator">
      <h2 id="statistik-inovator" className="tr-sr">{words.statsHeading}</h2>
      <ul className={styles.statsGrid} role="list">
        {items.map((item) => (
          <StatCard key={item.key} item={item} locale={locale} infoLabel={words.statInfoLabel(item.label)} />
        ))}
      </ul>
    </section>
  );
}
