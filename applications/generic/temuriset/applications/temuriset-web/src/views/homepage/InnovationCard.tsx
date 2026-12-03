'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import type { components } from '@/api/schema.generated';
import { Icon, type IconName } from '@/components/tr/Icon';
import { TktBadge } from '@/components/tr/TktBadge';
import { InventionBookmark } from '@/features/discovery/InventionBookmark';
import { DIMENSION_META, DIMENSION_STATUS_LABEL } from '@/features/discovery/breakdown';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor, sectorLabel } from '@/features/i18n/messages';
import { t } from '@/features/i18n/t';
import { fundingAmount } from '@/features/needs/fundingAmount';
import { PortfolioTrackRecord } from '@/views/homepage/PortfolioTrackRecord';
import styles from '@/views/homepage/homepage.module.css';

type PublicInvention = components['schemas']['PublicInventionSearchItem'];
type HomepageMatch = components['schemas']['HomepageMatchResponse'];

type CardProps = {
  item: PublicInvention;
  locale: Locale;
  match?: HomepageMatch;
  actingPartyId?: string;
  saved: boolean | null;
  listHref?: string;
  detailHref?: string;
  showBookmark?: boolean;
};

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function investorCount(count: number, positive: (n: number) => string, zero: string) {
  return count === 0 ? zero : positive(count);
}

function fitLevelLabel(
  percent: number,
  words: Pick<ReturnType<typeof messagesFor>['homepage'], 'fitStrong' | 'fitPotential' | 'fitWeak'>,
) {
  if (percent >= 70) return words.fitStrong;
  if (percent >= 50) return words.fitPotential;
  return words.fitWeak;
}

function CardMetric({ label, count, description, meaning, icon, locale, align, showInfo = false }: {
  label: string;
  count: number;
  description: string;
  meaning: string;
  icon: IconName;
  locale: Locale;
  align: 'start' | 'center' | 'end';
  showInfo?: boolean;
}) {
  const tipId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={styles.metric}
      data-align={align}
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
      <dt>
        <button
          type="button"
          className={styles.metricTrigger}
          aria-describedby={tipId}
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((current) => !current);
          }}>
          <span>{label}</span>
          {showInfo && <Icon name="info" size="small" className={styles.infoCue} />}
        </button>
      </dt>
      <dd>
        <span aria-hidden="true">
          <Icon name={icon} size="small" />
          {count.toLocaleString(locale === 'id' ? 'id-ID' : 'en-GB')}
        </span>
        <span id={tipId} role="tooltip" className={styles.metricTip}>
          <strong>{description}</strong>
          <span>{meaning}</span>
        </span>
      </dd>
    </div>
  );
}

export function InnovationCard({ item, locale, match, actingPartyId, saved, listHref, detailHref, showBookmark = true }: CardProps) {
  const messages = messagesFor(locale);
  const words = messages.homepage;
  const percent = match?.match_percentage;
  const hasBreakdown = Boolean(actingPartyId && percent != null && match?.breakdown?.length);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = item.photo?.url && item.photo.url !== failedPhoto ? item.photo : null;
  const photoUrl = photo?.url;
  const checkLoadedPhoto = useCallback((image: HTMLImageElement | null) => {
    // A published photo may have been withdrawn before React hydrated the card.
    if (photoUrl && image?.complete && image.naturalWidth === 0) setFailedPhoto(photoUrl);
  }, [photoUrl]);
  const [showFit, setShowFit] = useState(false);
  const flipped = showFit && hasBreakdown;
  const trigger = useRef<HTMLButtonElement>(null);
  const backHeading = useRef<HTMLHeadingElement>(null);
  const focusOnTurn = useRef(false);

  function turnCard(next: boolean) {
    focusOnTurn.current = true;
    setShowFit(next);
  }

  useLayoutEffect(() => {
    if (!focusOnTurn.current) return;
    focusOnTurn.current = false;
    (flipped ? backHeading.current : trigger.current)?.focus();
  }, [flipped]);

  return (
    <li id={`inovasi-${item.id}`} tabIndex={-1} className={styles.card} onKeyDown={(event) => {
      if (flipped && event.key === 'Escape') {
        event.preventDefault();
        turnCard(false);
      }
    }}>
      <article className={styles.flipStage} data-flipped={flipped}>
        <div className={styles.cardFront} inert={flipped} aria-hidden={flipped || undefined}>
          <div className={styles.cardMedia}>
            <div className={styles.cover} data-fallback={!photo}>
              {/* Owner photos use the revocable public URL directly. Both covers occupy the same space. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={photo?.url ?? 'illustration'} ref={checkLoadedPhoto} className={styles.productPhoto}
                src={photo?.url ?? '/innovation-placeholder.webp'} alt={photo?.alt ?? ''}
                lang={photo ? item.content_locale : undefined} width={photo?.width ?? 768} height={photo?.height ?? 432}
                data-orientation={photo?.orientation} loading={listHref ? 'lazy' : undefined}
                onError={photo ? () => setFailedPhoto(photo.url) : undefined} />
              <div className={styles.coverMeta}>
                {item.sector && <span className={styles.sector}>{sectorLabel(messages, item.sector)}</span>}
                {percent != null && !hasBreakdown && <span className={styles.fitScore}>{words.fitScore(percent)}</span>}
              </div>
              {!photo && <span className={styles.illustrationLabel}>{words.illustration}</span>}
            </div>
            {item.tkt_level != null && <div className={styles.coverTkt}><TktBadge level={item.tkt_level} locale={locale} compact /></div>}
          </div>
          <div className={styles.cardBody}>
            <h3 lang={item.content_locale}>{item.title}</h3>
            {item.summary && <p lang={item.content_locale} className={styles.cardSummary}>{item.summary}</p>}
            {(item.creator_name || item.institution_name) && (
              <div className={styles.byline}>
                <span className={styles.bylineIcon}><Icon name={item.creator_name ? 'user' : 'building'} size="small" /></span>
                <div>
                  {item.creator_name && <p><span className="tr-sr">{words.creatorLabel}{' · '}</span><strong>{item.creator_name}</strong></p>}
                  {item.institution_name && (
                    <p className={styles.institution}>
                      <span className={item.creator_name ? 'tr-sr' : undefined}>{words.institution}{' · '}</span>{item.institution_name}
                    </p>
                  )}
                </div>
              </div>
            )}
            <PortfolioTrackRecord count={item.portfolio_partnership_count} locale={locale} />
            {item.funding ? (
              <p className={styles.funding}>
                <span className={styles.fundingLabel}>{words.funding}</span>
                <span className={styles.fundingValue}>
                  <strong>{fundingAmount(item.funding, locale)}</strong>
                  {words.fundingBasis[item.funding.basis] && <span>{words.fundingBasis[item.funding.basis]}</span>}
                </span>
              </p>
            ) : (
              <p className={styles.noFunding}><span className={styles.fundingLabel}>{words.funding}</span>{words.fundingUnknown}</p>
            )}
          </div>
          <dl className={styles.metrics}>
            <CardMetric locale={locale} align="start" label={words.savedLabel} icon="bookmark" count={item.saved_count ?? 0}
              description={words.savedBy(item.saved_count ?? 0)} meaning={words.savedMeaning} />
            <CardMetric locale={locale} align="center" label={words.talksLabel} icon="chat" count={item.pitching_investor_count ?? 0}
              description={investorCount(item.pitching_investor_count ?? 0, words.pitchingWith, words.noPitching)}
              meaning={words.pitchingMeaning} />
            <CardMetric locale={locale} align="end" label={words.backersLabel} icon="partner" count={item.supporting_investor_count ?? 0}
              description={investorCount(item.supporting_investor_count ?? 0, words.supportedBy, words.noSupport)}
              meaning={words.supportingMeaning} showInfo />
          </dl>
          {hasBreakdown && percent != null && (
            <button ref={trigger} type="button" className={styles.fitButton}
              aria-controls={`kecocokan-${item.id}`} aria-expanded={flipped} onClick={() => turnCard(true)}>
              <span className={styles.fitRing} aria-hidden="true">
                <svg viewBox="0 0 44 44" className={styles.fitRingSvg} focusable="false">
                  <circle cx="22" cy="22" r={RING_RADIUS} className={styles.fitRingTrack} />
                  <circle cx="22" cy="22" r={RING_RADIUS} className={styles.fitRingArc}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, percent)) / 100)} />
                </svg>
                <span className={styles.fitRingValue}>{percent}%</span>
              </span>
              <span className={styles.fitMeta}>
                <span className={styles.fitTitle}>{words.fitLabel}</span>
                <span className={styles.fitLevel}>{fitLevelLabel(percent, words)}</span>
              </span>
              <span className={styles.fitDetailPill} aria-hidden="true">
                <Icon name="refresh" size="small" />
                {words.fitDetail}
              </span>
              <span className="tr-sr">{words.openFit}</span>
              <span className="tr-sr">{words.fitScore(percent)}</span>
              <span className="tr-sr" lang={item.content_locale}>{item.title}</span>
            </button>
          )}
          <div className={styles.cardActions}>
            {showBookmark && <InventionBookmark id={item.id} title={item.title} locale={locale} actingPartyId={actingPartyId}
              saved={saved} returnTo={`${listHref ?? localHref(locale, '/')}#inovasi-${item.id}`} />}
            <Link className={`tr-btn tr-btn--primary ${styles.detailAction}`} aria-label={`${words.viewInnovation} ${item.title}`}
              href={detailHref ?? localHref(locale, `/temuan/${item.id}`)}>
              {words.viewInnovation}
            </Link>
          </div>
        </div>
        {hasBreakdown && match?.breakdown && percent != null && (
          <section id={`kecocokan-${item.id}`} className={styles.cardBack} inert={!flipped} aria-hidden={!flipped}
            aria-labelledby={`aspek-${item.id}`}>
            <div className={styles.backHead}>
              <h3 id={`aspek-${item.id}`} tabIndex={-1} ref={backHeading}>{words.fitHeading}</h3>
              <p lang={item.content_locale}>{item.title}</p>
            </div>
            <div className={styles.overall}>
              <span>{words.overallFit}</span><strong>{percent}%</strong>
            </div>
            {match.mandate_title && <p className={styles.mandate}>{words.mandate} <strong>{match.mandate_title}</strong></p>}
            <dl className={styles.aspects}>
              {match.breakdown.map((aspect) => (
                <div key={aspect.id} className={styles.aspect}>
                  <dt>{t(DIMENSION_META[aspect.id].label)}</dt>
                  <dd>
                    <span>{aspect.score == null ? t(DIMENSION_STATUS_LABEL[aspect.status]) : `${aspect.score}%`}</span>
                    <span aria-hidden="true" className={styles.track} data-unknown={aspect.score == null}>
                      {aspect.score != null && <span style={{ width: `${aspect.score}%` }} />}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <button type="button" className={`tr-btn tr-btn--secondary ${styles.backButton}`} onClick={() => turnCard(false)}>
              <Icon name="refresh" size="small" />{words.backToCard}
            </button>
          </section>
        )}
      </article>
    </li>
  );
}
