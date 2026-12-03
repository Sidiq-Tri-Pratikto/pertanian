import Link from 'next/link';

import { Icon } from '@/components/tr/Icon';
import { SummaryList } from '@/components/tr/SummaryList';
import { TktBadge } from '@/components/tr/TktBadge';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor, sectorLabel, stageLabel } from '@/features/i18n/messages';
import { t } from '@/features/i18n/t';
import { fundingAmount } from '@/features/needs/fundingAmount';
import { publicRows, type Profile, type ProfileStats as ProfileStatsData } from '@/features/relationships/model';
import { PublicNav } from '@/views/public-journey/PublicNav';
import { ProfileStats } from '@/views/relationships/ProfileStats';
import styles from '@/views/relationships/profile.module.css';

type Props = {
  profile: Profile | null;
  locale?: Locale;
  investor?: boolean;
  backHref?: string | null;
};

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function defaultStats(profile: Profile): ProfileStatsData {
  if (profile.stats) return profile.stats;
  return {
    published_inventions_count: profile.inventions.length,
    in_talk_inventions_count: profile.inventions.filter((item) => (item.pitching_investor_count ?? 0) > 0).length,
    active_investor_talks_count: profile.inventions.reduce((sum, item) => sum + (item.pitching_investor_count ?? 0), 0),
    deal_count: profile.relationships.length,
    supporting_investors_count: 0,
    total_saved_count: profile.inventions.reduce((sum, item) => sum + (item.saved_count ?? 0), 0),
    tkt_min: null,
    tkt_max: null,
    sectors: [],
    stages: [],
  };
}

/**
 * Revamped public innovator profile: combines live track-record statistics (projects, active investor talks,
 * confirmed deals, verified saves), a structured mini CV without file uploads (education, work/affiliation,
 * focus areas, highlights), published innovation cards and dual-consented partnerships (FR-001, AC55).
 */
export function PublicProfileView({ profile, locale = 'id', investor = false, backHref = null }: Props) {
  const messages = messagesFor(locale);
  const words = messages.profile;
  const catalogueHref = localHref(locale, '/cari');
  const safeBack = backHref && backHref.startsWith('/') && !backHref.startsWith('//') ? backHref : null;
  const navPath = profile ? `/profiles/${profile.party_id}` : '/cari';

  if (!profile) {
    return (
      <div className={`tr-root ${styles.page}`}>
        <a className="tr-skip tr-link" href="#isi-profil">{messages.homepage.skip}</a>
        <PublicNav locale={locale} path={navPath} investor={investor} />
        <main id="isi-profil" tabIndex={-1} className={styles.emptyWrap}>
          <span className={styles.emptyIcon}><Icon name="lock" /></span>
          <h1>{words.notFoundTitle}</h1>
          <p>{words.notFoundBody}</p>
          <Link className="tr-btn tr-btn--primary" href={catalogueHref}>{words.backToCatalogue}</Link>
        </main>
      </div>
    );
  }

  if (profile.nothing_published) {
    return (
      <div className={`tr-root ${styles.page}`}>
        <a className="tr-skip tr-link" href="#isi-profil">{messages.homepage.skip}</a>
        <PublicNav locale={locale} path={navPath} investor={investor} />
        <main id="isi-profil" tabIndex={-1} className={styles.emptyWrap}>
          <span className={styles.emptyIcon}><Icon name="question" /></span>
          <h1>{profile.name}</h1>
          <p>{words.emptyBody}</p>
          <Link className="tr-btn tr-btn--primary" href={safeBack ?? catalogueHref}>
            {safeBack ? words.backToInnovation : words.backToCatalogue}
          </Link>
        </main>
      </div>
    );
  }

  const stats = defaultStats(profile);
  const cv = profile.cv ?? null;
  const currentWork = [cv?.current_role, cv?.current_organization].filter(Boolean).join(' · ');
  const hasMiniCv = Boolean(
    profile.bio ||
      cv?.experience?.length ||
      cv?.education?.length ||
      cv?.expertise?.length ||
      cv?.highlights?.length,
  );

  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi-profil">{messages.homepage.skip}</a>
      <PublicNav locale={locale} path={navPath} investor={investor} />
      <main id="isi-profil" tabIndex={-1}>
        <div className={styles.lead}>
          <div className={styles.container}>
            <Link className={styles.back} href={safeBack ?? catalogueHref}>
              <Icon name="left" size="small" />
              {safeBack ? words.backToInnovation : words.backToCatalogue}
            </Link>
            <header className={styles.hero}>
              <div className={styles.identity}>
                <span className={styles.monogram} aria-hidden="true">{initialsOf(profile.name)}</span>
                <div className={styles.identityCopy}>
                  <p className={styles.badge}>{words.badge}</p>
                  <h1>{profile.name}</h1>
                  {cv?.headline && <p className={styles.headline}>{cv.headline}</p>}
                  {(currentWork || cv?.location) && (
                    <div className={styles.metaLine}>
                      {currentWork && (
                        <span>
                          <Icon name="building" size="small" />
                          {currentWork}
                        </span>
                      )}
                      {cv?.location && (
                        <span>
                          <Icon name="globe" size="small" />
                          {cv.location}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className={styles.heroRight}>
                {cv?.expertise && cv.expertise.length > 0 && (
                  <ul className={styles.expertiseRow} aria-label={words.expertiseHeading}>
                    {cv.expertise.map((skill) => <li key={skill}>{skill}</li>)}
                  </ul>
                )}
                {profile.inventions.length > 0 && (
                  <a className="tr-btn tr-btn--primary" href="#portofolio-inovasi">
                    {words.jumpPortfolio}
                    <Icon name="arrow" size="small" />
                  </a>
                )}
              </div>
            </header>
          </div>
        </div>

        <div className={`${styles.container} ${styles.body}`}>
          <ProfileStats stats={stats} locale={locale} />

          <div className={styles.columns}>
            <div className={styles.mainCol}>
              {profile.inventions.length > 0 && (
                <section id="portofolio-inovasi" aria-labelledby="profil-inovasi">
                  <div className={styles.sectionTitleRow}>
                    <h2 id="profil-inovasi">{words.portfolioHeading}</h2>
                    <span className={styles.sectionSub}>{words.portfolioCount(profile.inventions.length)}</span>
                  </div>
                  <ul className={styles.portfolioList} role="list">
                    {profile.inventions.map((item) => {
                      const hasPublicPage = Boolean(item.public_page_enabled);
                      const detailHref = hasPublicPage
                        ? localHref(locale, `/temuan/${item.id}`)
                        : `/inventions/${item.id}`;
                      const metaLabel = [sectorLabel(messages, item.sector ?? ''), stageLabel(messages, item.stage)].filter(Boolean).join(' · ');
                      const pitchingCount = item.pitching_investor_count ?? 0;
                      const supportingCount = item.supporting_investor_count ?? 0;
                      const savedCount = item.saved_count ?? 0;
                      return (
                        <li key={item.id} className={styles.projectCard}>
                          <div className={styles.projectThumb}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.photo?.url ?? '/innovation-placeholder.webp'}
                              alt={item.photo?.alt ?? ''}
                              width={item.photo?.width ?? 768}
                              height={item.photo?.height ?? 432}
                            />
                            {!item.photo && <span className={styles.thumbFallbackLabel}>{messages.homepage.illustration}</span>}
                          </div>
                          <div className={styles.projectContent}>
                            <div className={styles.projectMeta}>
                              {metaLabel && <span className={styles.sectorTag}>{metaLabel}</span>}
                              {item.tkt_level != null && <TktBadge level={item.tkt_level} compact locale={locale} />}
                            </div>
                            <h3 lang={item.content_locale ?? 'id'}>{item.title}</h3>
                            {item.summary && <p className={styles.projectSummary} lang={item.content_locale ?? 'id'}>{item.summary}</p>}
                            {item.funding && (
                              <p className={styles.projectFunding}>
                                {fundingAmount(item.funding, locale)}{' '}
                                {messages.homepage.fundingBasis[item.funding.basis]}
                              </p>
                            )}
                            <ul className={styles.projectPills}>
                              {pitchingCount > 0 && (
                                <li data-highlight="true">
                                  <Icon name="chat" size="small" />
                                  {words.inTalkPill(pitchingCount)}
                                </li>
                              )}
                              {supportingCount > 0 && (
                                <li data-highlight="true">
                                  <Icon name="partner" size="small" />
                                  {words.backedPill(supportingCount)}
                                </li>
                              )}
                              {hasPublicPage && (
                                <li>
                                  <Icon name="bookmark" size="small" />
                                  {words.savedPill(savedCount)}
                                </li>
                              )}
                            </ul>
                            <div className={styles.projectFooter}>
                              <Link className="tr-btn tr-btn--secondary" href={detailHref}>
                                {words.viewInnovation}
                                <Icon name="arrow" size="small" />
                              </Link>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {profile.relationships.length > 0 && (
                <section aria-labelledby="profil-kerjasama">
                  <div className={styles.sectionTitleRow}>
                    <h2 id="profil-kerjasama">{words.dealsHeading}</h2>
                    <span className={styles.sectionSub}>{words.dealsSub}</span>
                  </div>
                  <ul className={styles.dealList} role="list">
                    {profile.relationships.map((relationship) => (
                      <li key={relationship.id} className={styles.dealCard}>
                        <div className={styles.dealHead}>
                          <span className={styles.dealRole}>
                            <Icon name="partner" size="small" />
                            {t(relationship.role)}
                          </span>
                          {relationship.counterpart_party_id && relationship.counterpart_name ? (
                            <Link className="tr-link" href={localHref(locale, `/profiles/${relationship.counterpart_party_id}`)}>
                              {relationship.counterpart_name}
                            </Link>
                          ) : null}
                        </div>
                        <SummaryList rows={publicRows(relationship.fields)} />
                        {relationship.inventions.length > 0 && (
                          <ul className={styles.dealInventions}>
                            {relationship.inventions.map((linked) => (
                              <li key={linked.id}>
                                <Link href={localHref(locale, `/temuan/${linked.id}`)}>
                                  <Icon name="bulb" size="small" />
                                  {linked.title}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className={styles.cvCol} aria-labelledby="mini-cv-heading">
              <section className={styles.cvCard}>
                <div className={styles.cvHeader}>
                  <span className={styles.statIcon}><Icon name="user" size="small" /></span>
                  <h2 id="mini-cv-heading">{words.miniCvHeading}</h2>
                </div>

                {!hasMiniCv ? (
                  <p className={styles.sectionSub}>{words.noMiniCvNote}</p>
                ) : (
                  <>
                    {profile.bio && (
                      <div className={styles.cvSection}>
                        <h3>{words.aboutHeading}</h3>
                        <p className={styles.bioText}>{profile.bio}</p>
                      </div>
                    )}

                    {cv?.experience && cv.experience.length > 0 && (
                      <div className={styles.cvSection}>
                        <h3>
                          <Icon name="building" size="small" />
                          {words.experienceHeading}
                        </h3>
                        <ol className={styles.timeline}>
                          {cv.experience.map((exp, index) => (
                            <li key={`${exp.organization}-${exp.role}-${index}`}>
                              {exp.period && <span className={styles.itemPeriod}>{exp.period}</span>}
                              <p className={styles.itemTitle}>{exp.role}</p>
                              <p className={styles.itemOrg}>{exp.organization}</p>
                              {exp.summary && <p className={styles.itemSummary}>{exp.summary}</p>}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {cv?.education && cv.education.length > 0 && (
                      <div className={styles.cvSection}>
                        <h3>
                          <Icon name="star" size="small" />
                          {words.educationHeading}
                        </h3>
                        <ul className={styles.eduList}>
                          {cv.education.map((edu, index) => (
                            <li key={`${edu.institution}-${edu.degree}-${index}`}>
                              {edu.year && <span className={styles.itemPeriod}>{edu.year}</span>}
                              <p className={styles.itemTitle}>{edu.degree}</p>
                              <p className={styles.itemOrg}>{edu.institution}</p>
                              {edu.field && <p className={styles.itemSummary}>{edu.field}</p>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {cv?.highlights && cv.highlights.length > 0 && (
                      <div className={styles.cvSection}>
                        <h3>
                          <Icon name="check" size="small" />
                          {words.highlightsHeading}
                        </h3>
                        <ul className={styles.highlightList}>
                          {cv.highlights.map((item, index) => (
                            <li key={`${item.title}-${index}`}>
                              <Icon name="check" size="small" />
                              <div>
                                <p className={styles.itemTitle}>{item.title}</p>
                                {(item.issuer || item.year) && (
                                  <p className={styles.itemOrg}>
                                    {[item.issuer, item.year].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </section>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
