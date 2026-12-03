'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { send } from '@/api/client';
import type { components } from '@/api/schema.generated';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/tr/Button';
import { Checkbox } from '@/components/tr/Checkbox';
import { Select } from '@/components/tr/Select';
import { Status } from '@/components/tr/Status';
import { TextArea } from '@/components/tr/TextArea';
import { TextField } from '@/components/tr/TextField';
import type { DocumentView } from '@/features/documents/model';
import { t } from '@/features/i18n/t';
import { useLocale } from '@/features/i18n/LocaleProvider';
import { fundingAmount } from '@/features/needs/fundingAmount';
import { BASES } from '@/features/needs/model';

type PublicPage = components['schemas']['PublicPageResponse'];
type Props = { inventionId: string; actingPartyId: string; version: number; page: PublicPage; documents: DocumentView[]; publishedCreators?: string[] };

const IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp']);
const LANGUAGES = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
];

/** The owner's available images, newest version of each, as photo choices. */
function photoChoices(documents: DocumentView[]) {
  return documents.flatMap((document) => {
    const latest = [...document.versions].reverse().find((version) => version.file_state === 'AVAILABLE' && IMAGE.has(version.media_type));
    return latest ? [{ value: `${document.id}:${latest.number}`, label: t('{title}, versi {n}', { title: document.title, n: latest.number }) }] : [];
  });
}

/**
 * The public invention page (051): what anyone may see signed out, with an optional photo and field-test summary.
 * Separate from investor news on purpose: turning the page on sends no email to anyone.
 */
export function PublicPageForm({ inventionId, actingPartyId, version, page, documents, publishedCreators = [] }: Props) {
  const router = useRouter();
  const locale = useLocale();
  const choices = photoChoices(documents);
  const [enabled, setEnabled] = useState(Boolean(page.enabled));
  const [creatorName, setCreatorName] = useState(page.creator_name ?? '');
  const [institutionName, setInstitutionName] = useState(page.institution_name ?? '');
  const creatorSuggestion = [...new Set(publishedCreators)].join(', ');
  const [fieldTest, setFieldTest] = useState(page.field_test ?? '');
  const [photo, setPhoto] = useState(page.photo ? `${page.photo.document_id}:${page.photo.version}` : '');
  const [alt, setAlt] = useState(page.photo?.alt ?? '');
  const [showPitching, setShowPitching] = useState(Boolean(page.show_pitching_activity));
  const [fundingId, setFundingId] = useState(page.funding_budget_id ?? '');
  const [shareFunding, setShareFunding] = useState(Boolean(page.show_funding_on_public_pages));
  const fundingOptions = (page.funding_choices ?? []).map((option) => {
    const basis = BASES.find((entry) => entry.value === option.basis)!;
    return {
      value: option.budget_id,
      label: [option.outcome, fundingAmount(option, locale), t(basis.label), option.period].join(' · '),
    };
  });
  const selectedFunding = fundingOptions.some((option) => option.value === fundingId) ? fundingId : '';
  const [language, setLanguage] = useState<string>(page.content_locale ?? 'id');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string; altError?: string } | null>(null);

  async function save() {
    if (photo && !alt.trim()) {
      setNotice({ tone: 'danger', text: t('Tulis apa yang terlihat di foto.'), altError: t('Tulis apa yang terlihat di foto, untuk pembaca layar dan saat foto tidak dimuat.') });
      return;
    }
    setBusy(true);
    setNotice(null);
    const [documentId, number] = photo.split(':');
    try {
      await send('PUT', `/api/v1/inventions/${inventionId}/public-page`, {
        acting_party_id: actingPartyId,
        expected_version: version,
        enabled,
        show_pitching_activity: enabled && showPitching,
        funding_budget_id: enabled ? selectedFunding || null : null,
        show_funding_on_public_pages: enabled && Boolean(selectedFunding) && shareFunding,
        field_test: fieldTest.trim() || null,
        creator_name: enabled ? creatorName.trim() || null : null,
        institution_name: enabled ? institutionName.trim() || null : null,
        photo: photo ? { document_id: documentId, version: Number(number) } : null,
        photo_alt: alt.trim() || null,
        content_locale: language,
      });
      setNotice({ tone: 'success', text: enabled ? t('Halaman publik tersimpan dan terlihat oleh siapa pun.') : t('Tersimpan. Halaman publik tidak terlihat.') });
      if (!enabled) {
        setShowPitching(false);
        setFundingId('');
        setShareFunding(false);
        setCreatorName('');
        setInstitutionName('');
      }
      router.refresh();
    } catch (error) {
      const failed = ApiError.from(error);
      setNotice({ tone: 'danger', text: failed.code === 'STALE_VERSION' ? t('Inovasi ini baru saja berubah. Muat ulang halaman lalu coba lagi.') : failed.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tr-panel tr-stack" aria-labelledby="halaman-publik">
      <h2 id="halaman-publik" className="tr-sys-type-heading-sm">
        {t('Halaman publik')}
      </h2>
      <p className="tr-muted">{t('Siapa pun dengan tautannya dapat membaca judul, ringkasan, sektor, tahap, serta foto dan uji lapangan di bawah. Ini terpisah dari kabar untuk investor: menyalakan halaman ini tidak mengirim email ke siapa pun.')}</p>
      <Checkbox id="halaman-publik-aktif" label={t('Tampilkan halaman publik inovasi ini')} checked={enabled} onChange={setEnabled} />
      <TextArea id="uji-lapangan" label={t('Ringkasan uji lapangan (opsional)')} hint={t('Apa yang sudah diuji, di mana, dan siapa yang melaporkannya.')} value={fieldTest} onChange={setFieldTest} rows={3} limit={600} />
      {enabled && (
        <>
          <TextField id="nama-pembuat-publik" label={t('Nama pembuat atau tim (opsional)')} value={creatorName} onChange={setCreatorName} maxLength={200}
            hint={t('Nama ini tampil di beranda, katalog, dan halaman detail inovasi. Anda bisa mencantumkan beberapa pembuat.')} />
          {!creatorName && creatorSuggestion && creatorSuggestion.length <= 200 ? (
            <div><Button onClick={() => setCreatorName(creatorSuggestion)}>{t('Gunakan nama pembuat dari versi terbit')}</Button></div>
          ) : null}
          <TextField id="institusi-publik" label={t('Institusi pembuat (opsional)')} value={institutionName} onChange={setInstitutionName} maxLength={160}
            hint={t('Kosongkan jika pembuat berkarya secara mandiri atau ingin menyembunyikan institusinya.')} />
        </>
      )}
      {choices.length ? (
        <>
          <Select id="foto-publik" label={t('Foto (opsional)')} hint={t('Data lokasi dan kamera di dalam foto dihapus sebelum ditampilkan.')} value={photo} onChange={setPhoto} options={choices} emptyLabel={t('Tanpa foto')} />
          {photo ? <TextField id="foto-alt" label={t('Apa yang terlihat di foto')} value={alt} onChange={setAlt} error={notice?.altError} required /> : null}
        </>
      ) : (
        <p className="tr-muted tr-sys-type-support">
          {t('Untuk menampilkan foto, unggah gambar JPEG, PNG atau WEBP di')}{' '}
          <Link className="tr-link" href={`/inventions/${inventionId}/edit?step=2`}>
            {t('langkah bukti')}
          </Link>
          .
        </p>
      )}
      {enabled && <Checkbox id="aktivitas-pitching-publik" label={t('Tampilkan jumlah investor dalam agenda pitching di beranda')} checked={showPitching} onChange={setShowPitching} />}
      {enabled && fundingOptions.length > 0 ? (
        <>
          <Select
            id="pendanaan-publik"
            label={t('Dana yang dicari untuk proyek ini (opsional)')}
            hint={t('Pilih anggaran yang benar-benar ingin Anda ajukan. Tujuan, nominal, dan periodenya akan tampil di beranda.')}
            value={selectedFunding}
            onChange={(next) => {
              setFundingId(next);
              setShareFunding(false);
            }}
            options={fundingOptions}
            emptyLabel={t('Sembunyikan pendanaan')}
          />
          {selectedFunding && (
            <Checkbox id="jangkauan-pendanaan" label={t('Tampilkan juga di katalog dan halaman detail')}
              checked={shareFunding} onChange={setShareFunding} />
          )}
        </>
      ) : enabled ? (
        <p className="tr-muted tr-sys-type-support">
          {t('Untuk menampilkan pendanaan, aktifkan permintaan proyek dengan nominal dan periode di')}{' '}
          <Link className="tr-link" href={`/support-requests?invention=${encodeURIComponent(inventionId)}`}>
            {t('Kebutuhan dan pendanaan')}
          </Link>.
        </p>
      ) : null}
      <Select id="bahasa-konten" label={t('Bahasa tulisan Anda')} hint={t('Pembaca halaman berbahasa lain melihat keterangan bahasa ini.')} value={language} onChange={setLanguage} options={LANGUAGES} emptyLabel={null} />
      <div className="tr-row">
        <Button intent="primary" busy={busy} busyLabel="Menyimpan…" onClick={() => void save()}>
          {t('Simpan halaman publik')}
        </Button>
        {page.enabled ? (
          <Link className="tr-link" href={`/temuan/${inventionId}`}>
            {t('Lihat halaman publik')}
          </Link>
        ) : null}
      </div>
      <div aria-live="polite">{notice ? <Status tone={notice.tone} label={notice.text} /> : null}</div>
    </section>
  );
}
