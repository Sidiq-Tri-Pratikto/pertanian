import Link from 'next/link';

import type { Me } from '@/api/client';
import { FactSource } from '@/components/tr/FactSource';
import { Icon } from '@/components/tr/Icon';
import { ScoreBreakdown } from '@/components/tr/ScoreBreakdown';
import { Status } from '@/components/tr/Status';
import { TktBadge } from '@/components/tr/TktBadge';
import type { Dimension } from '@/features/discovery/breakdown';
import { discoverHref, percent, score, type MatchResult } from '@/features/discovery/model';
import { SaveButton } from '@/features/discovery/SaveButton';
import { type Locale, localHref } from '@/features/i18n/locale';
import { messagesFor, sectorLabel, stageLabel } from '@/features/i18n/messages';
import { t } from '@/features/i18n/t';
import { fundingAmount } from '@/features/needs/fundingAmount';
import { CLAIM_KINDS, CLAIM_STATUSES, labelOf, type PublicInvention } from '@/features/portfolio/model';
import { publicInventionHref, publicSearchHref, type PublicSearchState } from '@/features/public-search/navigation';
import type { Teaser } from '@/features/subscriptions/api';
import { PortfolioTrackRecord } from '@/views/homepage/PortfolioTrackRecord';
import { PublicNav } from '@/views/public-journey/PublicNav';
import { DetailActivity } from '@/views/subscriptions/DetailActivity';
import { PublicPhoto, publishedOn } from '@/views/subscriptions/TeaserView';
import styles from '@/views/subscriptions/detail.module.css';

type InvestorDetailProps = {
  me: Me;
  publicView: PublicInvention;
  teaser?: Teaser | null;
  saved: boolean;
  mandateFit: MatchResult[];
  locale?: Locale;
  search?: PublicSearchState;
  fromWorkspace?: boolean;
};

/**
 * Signed-in investor innovation brief: combines the public showcase with deeper due-diligence fields
 * (mandate fit breakdown, problem/solution/users, full TKT bar, current & planned facts with provenance,
 * team & rights claims, document sharing policy, save action and innovator profile jump).
 */
export function InvestorInventionView({
  me,
  publicView,
  teaser = null,
  saved,
  mandateFit,
  locale = 'id',
  search,
  fromWorkspace = false,
}: InvestorDetailProps) {
  const messages = messagesFor(locale);
  const words = messages.teaser;
  const content = teaser?.content_locale ?? 'id';
  const currentPath = fromWorkspace ? `/inventions/${publicView.id}` : publicInventionHref(locale, publicView.id, search);
  const backHref = fromWorkspace ? discoverHref('inventions') : publicSearchHref(locale, search);
  const backLabel = fromWorkspace ? words.discoverBack : words.catalogue;
  const stages = [sectorLabel(messages, publicView.sector), stageLabel(messages, publicView.stage)].filter(Boolean).join(' · ');
  const creatorDisplay = teaser?.creator_name || publicView.managing_party_name;
  const institutionDisplay = teaser?.institution_name;
  const portfolioCount = teaser?.portfolio_partnership_count ?? publicView.portfolio_partnership_count ?? null;
  const savedCount = teaser?.saved_count ?? publicView.saved_count ?? 0;
  const pitchingCount = teaser?.pitching_investor_count ?? publicView.pitching_investor_count ?? 0;
  const supportingCount = teaser?.supporting_investor_count ?? publicView.supporting_investor_count ?? 0;
  const profileHref = `${localHref(locale, `/profiles/${publicView.managing_party_id}`)}?dari=${encodeURIComponent(currentPath)}`;
  const currentFacts = publicView.facts.filter((fact) => fact.timing === 'CURRENT');
  const plannedFacts = publicView.facts.filter((fact) => fact.timing !== 'CURRENT');
  const orderedFacts = [...currentFacts, ...plannedFacts];
  const funding = teaser?.funding;

  return (
    <div className={`tr-root ${styles.page}`}>
      <a className="tr-skip tr-link" href="#isi">{messages.homepage.skip}</a>
      <PublicNav locale={locale} path={currentPath} investor />
      <main id="isi" tabIndex={-1}>
        <div className={styles.lead}>
          <div className={styles.container}>
            <Link className={styles.back} href={backHref}><Icon name="left" size="small" />{backLabel}</Link>
            <article className={`${styles.hero} ${teaser?.photo ? styles.withPhoto : ''}`} aria-labelledby="innovation-title">
              <div className={styles.intro}>
                <div className={styles.badges}>
                  {stages && <p className={styles.category}>{stages}</p>}
                  <p className={styles.investorBadge}>
                    <Icon name="shield" size="small" />
                    {words.investorViewBadge}
                  </p>
                </div>
                <h1 id="innovation-title" lang={content}>{publicView.title}</h1>
              </div>
              {teaser?.photo && <PublicPhoto photo={teaser.photo} contentLocale={content} />}
              <div className={styles.story}>
                {content !== locale && <p className={styles.language}>{words.writtenIn}</p>}
                {publicView.summary && <p className={styles.summary} lang={content}>{publicView.summary}</p>}
                <div className={styles.innovatorCard}>
                  <div className={styles.innovatorTop}>
                    <div className={styles.credit}>
                      <span className={styles.avatar}><Icon name="user" /></span>
                      <div>
                        <p className={styles.creator}>{creatorDisplay}</p>
                        {institutionDisplay && <p className={styles.institution}>{institutionDisplay}</p>}
                        <p className={creatorDisplay === publicView.managing_party_name ? 'tr-sr' : styles.institution}>
                          {words.managedBy(publicView.managing_party_name)}
                        </p>
                      </div>
                    </div>
                    <Link className={`tr-btn tr-btn--secondary ${styles.innovatorAction}`} href={profileHref}>
                      <Icon name="user" size="small" />
                      {words.viewInnovator}
                    </Link>
                  </div>
                  <PortfolioTrackRecord count={portfolioCount} locale={locale} />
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
                  <SaveButton
                    subjectType="INVENTION"
                    subjectId={publicView.id}
                    title={publicView.title}
                    saved={saved}
                    actingPartyId={me.active_party_id}
                    label="Simpan inovasi"
                    intent="primary"
                  />
                  <Status tone="neutral" label={words.pitchComingSoon} />
                </div>
              </div>
            </article>
          </div>
        </div>
        <div className={`${styles.container} ${styles.body}`}>
          <div className={styles.facts}>
            <div className={styles.factsGroup}>
              {publicView.published_at && (
                <p title={words.published}>
                  <Icon name="calendar" size="small" />
                  <span className="tr-sr">{words.published}</span>
                  <time dateTime={publicView.published_at}>{publishedOn(publicView.published_at, locale)}</time>
                </p>
              )}
              <span className={styles.versionPill}>{words.versionTag(publicView.number)}</span>
              {publicView.readiness ? (
                <TktBadge level={publicView.readiness.tkt_level} compact locale={locale} />
              ) : null}
            </div>
            <DetailActivity
              locale={locale}
              savedCount={savedCount}
              pitchingCount={pitchingCount}
              supportingCount={supportingCount}
            />
          </div>

          <div className={styles.columns}>
            <div className={styles.notes}>
              <section className={styles.deepCard} aria-labelledby="detail-produk">
                <div className={styles.sectionHead}>
                  <span className={styles.sectionIcon}><Icon name="bulb" /></span>
                  <h2 id="detail-produk">{words.productDetails}</h2>
                </div>
                <dl className={styles.deepGrid}>
                  <div>
                    <dt>{words.problem}</dt>
                    <dd lang={content}>{publicView.problem || words.notFilled}</dd>
                  </div>
                  <div>
                    <dt>{words.solution}</dt>
                    <dd lang={content}>{publicView.solution || words.notFilled}</dd>
                  </div>
                  <div>
                    <dt>{words.intendedUsers}</dt>
                    <dd lang={content}>{publicView.intended_users || words.notFilled}</dd>
                  </div>
                  <div>
                    <dt>{words.stageLabel}</dt>
                    <dd>{stageLabel(messages, publicView.stage) || words.notFilled}</dd>
                  </div>
                </dl>
              </section>

              {(publicView.readiness || teaser?.field_test_summary) && (
                <section className={styles.deepCard} aria-labelledby="kesiapan-uji">
                  <div className={styles.sectionHead}>
                    <span className={styles.sectionIcon}><Icon name="check" /></span>
                    <h2 id="kesiapan-uji">{publicView.readiness ? words.readinessTitle : words.fieldTest}</h2>
                  </div>
                  {publicView.readiness && (
                    <TktBadge
                      level={publicView.readiness.tkt_level}
                      stageLabel={stageLabel(messages, publicView.stage) || undefined}
                      note={publicView.readiness.note}
                      hasEvidence={publicView.readiness.has_evidence}
                      showBar
                      showMeta
                      locale={locale}
                    />
                  )}
                  {teaser?.field_test_summary && (
                    <div className={styles.field}>
                      <div>
                        <h3 className="tr-sys-type-label">{words.fieldTest}</h3>
                        <p lang={content}>{teaser.field_test_summary}</p>
                      </div>
                    </div>
                  )}
                </section>
              )}

              <section className={styles.deepCard} aria-labelledby="fakta-inovasi">
                <div className={styles.sectionHead}>
                  <span className={styles.sectionIcon}><Icon name="star" /></span>
                  <h2 id="fakta-inovasi">{words.factsTitle}</h2>
                </div>
                {orderedFacts.length ? (
                  <ul className={styles.factList}>
                    {orderedFacts.map((fact, index) => (
                      <li key={`${fact.label}-${index}`}>
                        <span className={styles.factLabel}>{fact.label}</span>
                        <FactSource
                          value={`${fact.value} ${fact.unit ?? ''}`.trim()}
                          timing={fact.timing}
                          provenance={fact.provenance ?? undefined}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.helperNote}>{words.noFacts}</p>
                )}
              </section>

              {teaser?.follow_enabled && (
                <section className={`${styles.deepCard} ${styles.updates}`} aria-labelledby="kabar-terbaru">
                  <h2 id="kabar-terbaru">{words.updates}</h2>
                  {teaser.latest_updates?.length ? (
                    <ol>
                      {teaser.latest_updates.map((update) => (
                        <li key={update.id}>
                          <p className={styles.date}>
                            <time dateTime={update.published_at}>{publishedOn(update.published_at, locale)}</time>
                            {update.content_locale !== locale && ` · ${words.writtenIn}`}
                          </p>
                          <h3 lang={update.content_locale}>{update.title}</h3>
                          <p className={styles.fullBody} lang={update.content_locale}>{update.body}</p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className={styles.noUpdates}>{words.noUpdates}</p>
                  )}
                </section>
              )}

              <section className={styles.deepCard} aria-labelledby="orang-hak">
                <div className={styles.sectionHead}>
                  <span className={styles.sectionIcon}><Icon name="user" /></span>
                  <h2 id="orang-hak">{words.claimsTitle}</h2>
                </div>
                {publicView.claims.length ? (
                  <>
                    <ul className={styles.claimList}>
                      {publicView.claims.map((claim, index) => (
                        <li key={`${claim.subject_name}-${index}`}>
                          <strong>{claim.subject_name}</strong>
                          <p className={styles.claimMeta}>
                            {labelOf(CLAIM_KINDS, claim.kind)} · {labelOf(CLAIM_STATUSES, claim.status) || t('Diperiksa')}
                            {claim.scope ? ` · ${words.scope}: ${claim.scope}` : ''}
                            {claim.source ? ` · ${words.source}: ${claim.source}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <p className={styles.helperNote}>{words.claimsNote}</p>
                  </>
                ) : (
                  <p className={styles.helperNote}>{words.noClaims}</p>
                )}
              </section>

              {publicView.keywords.length > 0 && (
                <section className={styles.topics} aria-labelledby="topik">
                  <h2 id="topik">{words.topics}</h2>
                  <ul lang={content}>
                    {publicView.keywords.map((keyword, index) => <li key={`${keyword}-${index}`}>{keyword}</li>)}
                  </ul>
                </section>
              )}
            </div>

            <aside className={styles.investorAside} aria-label={words.mandateFitTitle}>
              <section className={styles.fitPanel} aria-labelledby="kecocokan-mandat-anda">
                <h2 id="kecocokan-mandat-anda">{words.mandateFitTitle}</h2>
                {mandateFit.length ? (
                  <>
                    <p className={styles.helperNote}>{words.mandateFitHint}</p>
                    <ul className={styles.mandateList}>
                      {mandateFit.map((item) => (
                        <li key={item.opportunity_id} className={styles.mandateCard}>
                          <div className={styles.mandateHead}>
                            <h3>{item.title}</h3>
                            <div className={styles.mandateScoreRow}>
                              <Status tone="neutral" icon={null} label={t(item.label)} />
                              <span className={styles.scoreRange}>
                                {words.scoreRange(
                                  score(item.fit.lower, 'lower'),
                                  score(item.fit.upper, 'upper'),
                                  percent(item.fit.coverage),
                                )}
                              </span>
                            </div>
                          </div>
                          <ScoreBreakdown dimensions={((item as { breakdown?: Dimension[] }).breakdown ?? []) as Dimension[]} />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <>
                    <p className={styles.helperNote}>{words.noMandateBody}</p>
                    <Link className="tr-btn tr-btn--secondary" href="/opportunities">{words.manageMandates}</Link>
                  </>
                )}
              </section>

              <section className={styles.sideCard} aria-labelledby="dokumen-inovasi">
                <div className={styles.sectionHead}>
                  <span className={styles.sectionIcon}><Icon name="file" /></span>
                  <h2 id="dokumen-inovasi">{words.documentsTitle}</h2>
                </div>
                <p className={styles.helperNote}>{words.documentsBody}</p>
                <div className={styles.sideLinks}>
                  <Link className="tr-link" href="/pitches">{words.openPitches}</Link>
                </div>
              </section>

              <section className={styles.sideCard} aria-labelledby="dukungan-inovasi">
                <div className={styles.sectionHead}>
                  <span className={styles.sectionIcon}><Icon name="banknote" /></span>
                  <h2 id="dukungan-inovasi">{words.supportNeedsTitle}</h2>
                </div>
                <p className={styles.helperNote}>{words.supportNeedsBody}</p>
                <div className={styles.sideLinks}>
                  <Link className="tr-link" href={discoverHref('inventions')}>{words.openDiscover}</Link>
                </div>
              </section>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
