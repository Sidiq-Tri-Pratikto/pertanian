import Link from 'next/link';
import type { CSSProperties } from 'react';

import { Icon } from '@/components/tr/Icon';
import { TktBadge } from '@/components/tr/TktBadge';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor, sectorLabel, stageLabel } from '@/features/i18n/messages';
import { fundingAmount } from '@/features/needs/fundingAmount';
import { publicInventionHref, publicSearchHref, type PublicSearchState } from '@/features/public-search/navigation';
import { FollowForm } from '@/features/subscriptions/FollowForm';
import type { Teaser } from '@/features/subscriptions/api';
import { PortfolioTrackRecord } from '@/views/homepage/PortfolioTrackRecord';
import { PublicNav } from '@/views/public-journey/PublicNav';
import { DetailActivity } from '@/views/subscriptions/DetailActivity';
import { UnavailableDetail } from '@/views/subscriptions/UnavailableDetail';
import styles from '@/views/subscriptions/detail.module.css';

type DetailProps = { teaser: Teaser | null; locale?: Locale; search?: PublicSearchState };

/** The inventor's public presentation, with only the information its owner chose to share. */
export function TeaserView({ teaser, locale = 'id', search }: DetailProps) {
  const messages = messagesFor(locale);
  const words = messages.teaser;
  const catalogue = publicSearchHref(locale, search);
  if (!teaser) return <UnavailableDetail locale={locale} />;
  const currentPath = publicInventionHref(locale, teaser.id, search);
  const detail = encodeURIComponent(`/inventions/${teaser.id}`);
  const content = teaser.content_locale ?? 'id';
  const stages = [sectorLabel(messages, teaser.sector), stageLabel(messages, teaser.stage)].filter(Boolean).join(' · ');
  const hasNotes = Boolean(teaser.field_test_summary || teaser.keywords.length || teaser.follow_enabled);
  const creditLabel = teaser.creator_name ? messages.homepage.creatorLabel : messages.homepage.portfolioManager;
  const funding = teaser.funding;
  const profileHref = teaser.managing_party_id
    ? `${localHref(locale, `/profiles/${teaser.managing_party_id}`)}?dari=${encodeURIComponent(currentPath)}`
    : null;
  const showActivity = Boolean(teaser.follow_enabled && (teaser.saved_count != null || teaser.pitching_investor_count != null || teaser.supporting_investor_count != null));

  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi">{messages.homepage.skip}</a>
      <PublicNav locale={locale} path={currentPath} />
      <main id="isi" tabIndex={-1}>
        <div className={styles.lead}>
          <div className={styles.container}>
            <Link className={styles.back} href={catalogue}><Icon name="left" size="small" />{words.catalogue}</Link>
            <article className={`${styles.hero} ${teaser.photo ? styles.withPhoto : ''}`} aria-labelledby="innovation-title">
              <div className={styles.intro}>
                {stages && (
                  <div className={styles.badges}>
                    <p className={styles.category}>{stages}</p>
                  </div>
                )}
                <h1 id="innovation-title" lang={content}>{teaser.title}</h1>
              </div>
              {teaser.photo && <PublicPhoto photo={teaser.photo} contentLocale={content} />}
              <div className={styles.story}>
                {content !== locale && <p className={styles.language}>{words.writtenIn}</p>}
                <p className={styles.summary} lang={content}>{teaser.summary}</p>
                <div className={styles.innovatorCard}>
                  <div className={styles.innovatorTop}>
                    <div className={styles.credit} title={creditLabel}>
                      <span className={styles.avatar}><Icon name="user" /></span>
                      <div>
                        <p className={styles.creator}>
                          <span className="tr-sr">{creditLabel} · </span>{teaser.creator_name || teaser.inventor_name}
                        </p>
                        {teaser.institution_name && <p className={styles.institution}>{teaser.institution_name}</p>}
                      </div>
                    </div>
                    {profileHref && (
                      <Link className={`tr-btn tr-btn--secondary ${styles.innovatorAction}`} href={profileHref}>
                        <Icon name="user" size="small" />
                        {words.viewInnovator}
                      </Link>
                    )}
                  </div>
                  <PortfolioTrackRecord count={teaser.portfolio_partnership_count} locale={locale} />
                </div>
                {funding && (
                  <div className={styles.funding} title={messages.homepage.funding}>
                    <span className={styles.fundingIcon}><Icon name="banknote" /></span>
                    <div>
                      <p className={styles.amount}>
                        <span className="tr-sr">{messages.homepage.funding} · </span>
                        <strong>{fundingAmount(funding, locale)}</strong>{' '}{messages.homepage.fundingBasis[funding.basis]}
                      </p>
                      <p className={styles.outcome}>
                        <span lang={content}>{funding.outcome}</span>{funding.period && <> · <span lang={content}>{funding.period}</span></>}
                      </p>
                    </div>
                  </div>
                )}
                <div className={styles.actions}>
                  <a className="tr-btn tr-btn--primary" href="#detail">{words.investorAction}<Icon name="arrow" size="small" /></a>
                  {teaser.follow_enabled && (
                    <a className={styles.secondary} href="#ikuti"><Icon name="inbox" size="small" />{words.followAction}</a>
                  )}
                </div>
              </div>
            </article>
          </div>
        </div>
        <div className={`${styles.container} ${styles.body}`}>
          {(teaser.published_at || teaser.tkt_level || showActivity) && (
            <div className={styles.facts}>
              <div className={styles.factsGroup}>
                {teaser.published_at && (
                  <p title={words.published}>
                    <Icon name="calendar" size="small" />
                    <span className="tr-sr">{words.published}</span>
                    <time dateTime={teaser.published_at}>{publishedOn(teaser.published_at, locale)}</time>
                  </p>
                )}
                {teaser.tkt_level ? <TktBadge level={teaser.tkt_level} compact locale={locale} /> : null}
              </div>
              {showActivity && (
                <DetailActivity
                  locale={locale}
                  savedCount={teaser.saved_count ?? 0}
                  pitchingCount={teaser.pitching_investor_count ?? 0}
                  supportingCount={teaser.supporting_investor_count ?? 0}
                />
              )}
            </div>
          )}
          <div className={styles.columns}>
            {hasNotes && <div className={styles.notes}>
              {teaser.follow_enabled && (
                <section className={styles.updates} aria-labelledby="kabar-terbaru">
                  <h2 id="kabar-terbaru">{words.updates}</h2>
                  {teaser.latest_updates?.length ? (
                    <ol>
                      {teaser.latest_updates.map((update) => {
                        const excerpt = updateExcerpt(update);
                        return (
                          <li key={update.id}>
                            <p className={styles.date}>
                              <time dateTime={update.published_at}>{publishedOn(update.published_at, locale)}</time>
                              {update.content_locale !== locale && ` · ${words.writtenIn}`}
                            </p>
                            <h3 lang={update.content_locale}>{update.title}</h3>
                            {excerpt && <p className={styles.excerpt} lang={update.content_locale}>{excerpt}</p>}
                          </li>
                        );
                      })}
                    </ol>
                  ) : <p className={styles.noUpdates}>{words.noUpdates}</p>}
                </section>
              )}
              {teaser.field_test_summary && <section className={styles.field} aria-labelledby="uji">
                <span className={styles.sectionIcon}><Icon name="check" /></span>
                <div>
                  <h2 id="uji">{words.fieldTest}</h2>
                  <p lang={content}>{teaser.field_test_summary}</p>
                </div>
              </section>}
              {teaser.keywords.length > 0 && (
                <section className={styles.topics} aria-labelledby="topik">
                  <h2 id="topik">{words.topics}</h2>
                  <ul lang={content}>
                    {teaser.keywords.map((keyword, index) => <li key={`${keyword}-${index}`}>{keyword}</li>)}
                  </ul>
                </section>
              )}
            </div>}
            <section id="detail" tabIndex={-1} className={styles.access} aria-labelledby="akses-investor">
              <h2 id="akses-investor">{words.moreTitle}</h2>
              <ul className={styles.benefits}>
                <li><Icon name="bulb" size="small" /><span>{words.progressBenefit}</span></li>
                <li><Icon name="partner" size="small" /><span>{words.fitBenefit}</span></li>
                <li><Icon name="file" size="small" /><span>{words.documentBenefit}</span></li>
              </ul>
              <Link className="tr-btn tr-btn--primary" href={localHref(locale, `/start?kembali=${detail}`)}>{words.signUp}</Link>
              <Link className={styles.secondary} href={localHref(locale, `/start?masuk=1&kembali=${detail}`)}>{words.signIn}</Link>
            </section>
            {teaser.follow_enabled && (
              <div className={styles.follow}>
                <FollowForm inventionId={teaser.id} />
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/** Quote a short part of an update. A one-line update can stand on its title alone. */
function updateExcerpt(update: NonNullable<Teaser['latest_updates']>[number]): string {
  const body = update.body.trim().replace(/\s+/g, ' ');
  const [first] = new Intl.Segmenter(update.content_locale, { granularity: 'sentence' }).segment(body);
  const sentence = first?.segment.trim() ?? '';
  const chars = Array.from(sentence);
  if (chars.length > 112) {
    const start = chars.slice(0, 111).join('');
    const space = start.lastIndexOf(' ');
    return (space > start.length / 2 ? start.slice(0, space) : start).trimEnd() + '…';
  }
  const title = update.title.trim().replace(/[.!?]+$/, '').toLocaleLowerCase(update.content_locale);
  return sentence !== body && sentence.replace(/[.!?]+$/, '').toLocaleLowerCase(update.content_locale) !== title ? sentence : '';
}

/** A calendar date in Jakarta time, in the page's language. */
export function publishedOn(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(iso));
}

type Photo = NonNullable<Teaser['photo']>;

/** The original EXIF orientation is recorded separately because served photos are stripped of metadata. */
export function PublicPhoto({ photo, contentLocale }: { photo: Photo; contentLocale: string }) {
  const orientation = photo.orientation ?? 1;
  const turned = orientation >= 5;
  const degrees = [0, 0, 0, 180, 180, 90, 90, -90, -90][orientation] ?? 0;
  const mirror = [2, 4, 5, 7].includes(orientation);
  const transform = [turned && 'translate(-50%, -50%)', mirror && 'scaleX(-1)', degrees && `rotate(${degrees}deg)`].filter(Boolean).join(' ');
  const height = turned ? photo.width : photo.height;
  const width = turned ? photo.height : photo.width;
  return (
    <div className={styles.media}>
      <div className={styles.frame} style={{ aspectRatio: `${width} / ${height}`, '--photo-ratio': width / height } as CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the public gateway already serves a cleaned image. */}
        <img className={turned ? styles.turned : undefined} src={photo.url} alt={photo.alt} lang={contentLocale}
          width={photo.width} height={photo.height} fetchPriority="high" style={{
            ...(turned && { width: `${(100 * photo.width) / photo.height}%`, height: `${(100 * photo.height) / photo.width}%` }),
            transform: transform || undefined,
          }} />
      </div>
    </div>
  );
}
