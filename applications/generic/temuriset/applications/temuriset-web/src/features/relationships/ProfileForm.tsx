'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { send } from '@/api/client';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/tr/Button';
import { Checkbox } from '@/components/tr/Checkbox';
import { Status } from '@/components/tr/Status';
import { TextArea } from '@/components/tr/TextArea';
import { TextField } from '@/components/tr/TextField';
import { VersionConflict } from '@/components/tr/VersionConflict';
import type { ProfileCv, ProfileSettings } from '@/features/relationships/model';
import { RelationshipError } from '@/features/relationships/RelationshipError';
import { t } from '@/features/i18n/t';

function emptyCv(cv?: ProfileCv): ProfileCv {
  return {
    headline: cv?.headline ?? '',
    location: cv?.location ?? '',
    current_role: cv?.current_role ?? '',
    current_organization: cv?.current_organization ?? '',
    expertise: cv?.expertise ?? [],
    experience: cv?.experience ?? [],
    education: cv?.education ?? [],
    highlights: cv?.highlights ?? [],
  };
}

export function ProfileForm({ profile }: { profile: ProfileSettings }) {
  const router = useRouter();
  const initialCv = emptyCv(profile.cv);
  const [saved, setSaved] = useState<ProfileSettings | null>(null);
  const [bio, setBio] = useState(profile.bio);
  const [published, setPublished] = useState(profile.published);
  const [headline, setHeadline] = useState(initialCv.headline ?? '');
  const [location, setLocation] = useState(initialCv.location ?? '');
  const [currentRole, setCurrentRole] = useState(initialCv.current_role ?? '');
  const [currentOrg, setCurrentOrg] = useState(initialCv.current_organization ?? '');
  const [expertiseText, setExpertiseText] = useState((initialCv.expertise ?? []).join(', '));
  const [education, setEducation] = useState(initialCv.education ?? []);
  const [experience, setExperience] = useState(initialCv.experience ?? []);
  const [highlights, setHighlights] = useState(initialCv.highlights ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ failure: ApiError; attempt: number } | null>(null);
  const version = Math.max(profile.version, saved?.version ?? 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const cv: ProfileCv = {
      headline: headline.trim(),
      location: location.trim(),
      current_role: currentRole.trim(),
      current_organization: currentOrg.trim(),
      expertise: expertiseText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 8),
      experience: experience.filter((item) => item.role.trim() && item.organization.trim()),
      education: education.filter((item) => item.degree.trim() && item.institution.trim()),
      highlights: highlights.filter((item) => item.title.trim()),
    };
    try {
      const result = await send<ProfileSettings>('PUT', '/api/v1/profiles/me', {
        acting_party_id: profile.party_id, expected_version: version, bio, published, cv,
      });
      setError(null);
      setSaved(result);
    } catch (failure) {
      setError((previous) => ({ failure: ApiError.from(failure), attempt: (previous?.attempt ?? 0) + 1 }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="tr-stack" onSubmit={submit} noValidate>
      {error?.failure.code === 'STALE_VERSION' ? <VersionConflict what={error.failure.message}
        currentVersion={error.failure.currentVersion?.toString()} onRefresh={() => { setError(null); router.refresh(); }} /> :
        error ? <RelationshipError error={error} prefix="bio" /> : null}
      <TextArea id="bio-bio" label={t('Biografi')} rows={3} limit={2000} value={bio} onChange={setBio} />
      <TextField id="bio-headline" label={t('Ringkasan peran')} value={headline} onChange={setHeadline} hint={t('Contoh: Peneliti & Pengembang Teknologi Aksesibilitas Kota')} />
      <TextField id="bio-role" label={t('Pekerjaan / posisi saat ini')} value={currentRole} onChange={setCurrentRole} />
      <TextField id="bio-org" label={t('Tempat kerja / institusi saat ini')} value={currentOrg} onChange={setCurrentOrg} />
      <TextField id="bio-location" label={t('Domisili')} value={location} onChange={setLocation} hint={t('Contoh: Surakarta, Jawa Tengah')} />
      <TextField id="bio-expertise" label={t('Bidang keahlian')} value={expertiseText} onChange={setExpertiseText} hint={t('Pisahkan dengan koma, maksimal 8 keahlian.')} />

      <fieldset className="tr-stack">
        <legend className="tr-sys-type-label">{t('Riwayat pendidikan')}</legend>
        {education.map((item, index) => (
          <div key={index} className="tr-panel tr-stack">
            <TextField id={`edu-degree-${index}`} label={t('Gelar / jenjang')} value={item.degree}
              onChange={(value) => setEducation((list) => list.map((row, idx) => (idx === index ? { ...row, degree: value } : row)))} />
            <TextField id={`edu-inst-${index}`} label={t('Universitas / institusi')} value={item.institution}
              onChange={(value) => setEducation((list) => list.map((row, idx) => (idx === index ? { ...row, institution: value } : row)))} />
            <TextField id={`edu-field-${index}`} label={t('Bidang studi')} value={item.field ?? ''}
              onChange={(value) => setEducation((list) => list.map((row, idx) => (idx === index ? { ...row, field: value } : row)))} />
            <TextField id={`edu-year-${index}`} label={t('Tahun lulus')} value={item.year ?? ''}
              onChange={(value) => setEducation((list) => list.map((row, idx) => (idx === index ? { ...row, year: value } : row)))} />
            <Button type="button" onClick={() => setEducation((list) => list.filter((_, idx) => idx !== index))}>{t('Hapus')}</Button>
          </div>
        ))}
        {education.length < 6 && (
          <div className="tr-row">
            <Button type="button" onClick={() => setEducation((list) => [...list, { degree: '', institution: '', year: '', field: '' }])}>
              {t('Tambah pendidikan')}
            </Button>
          </div>
        )}
      </fieldset>

      <fieldset className="tr-stack">
        <legend className="tr-sys-type-label">{t('Pengalaman kerja & afiliasi')}</legend>
        {experience.map((item, index) => (
          <div key={index} className="tr-panel tr-stack">
            <TextField id={`exp-role-${index}`} label={t('Posisi')} value={item.role}
              onChange={(value) => setExperience((list) => list.map((row, idx) => (idx === index ? { ...row, role: value } : row)))} />
            <TextField id={`exp-org-${index}`} label={t('Perusahaan / lembaga')} value={item.organization}
              onChange={(value) => setExperience((list) => list.map((row, idx) => (idx === index ? { ...row, organization: value } : row)))} />
            <TextField id={`exp-period-${index}`} label={t('Periode')} value={item.period ?? ''}
              onChange={(value) => setExperience((list) => list.map((row, idx) => (idx === index ? { ...row, period: value } : row)))} />
            <TextArea id={`exp-summary-${index}`} label={t('Ringkasan kontribusi')} rows={2} limit={300} value={item.summary ?? ''}
              onChange={(value) => setExperience((list) => list.map((row, idx) => (idx === index ? { ...row, summary: value } : row)))} />
            <Button type="button" onClick={() => setExperience((list) => list.filter((_, idx) => idx !== index))}>{t('Hapus')}</Button>
          </div>
        ))}
        {experience.length < 8 && (
          <div className="tr-row">
            <Button type="button" onClick={() => setExperience((list) => [...list, { role: '', organization: '', period: '', summary: '' }])}>
              {t('Tambah pengalaman')}
            </Button>
          </div>
        )}
      </fieldset>

      <fieldset className="tr-stack">
        <legend className="tr-sys-type-label">{t('Sorotan & pencapaian')}</legend>
        {highlights.map((item, index) => (
          <div key={index} className="tr-panel tr-stack">
            <TextField id={`hl-title-${index}`} label={t('Judul pencapaian / HKI / hibah')} value={item.title}
              onChange={(value) => setHighlights((list) => list.map((row, idx) => (idx === index ? { ...row, title: value } : row)))} />
            <TextField id={`hl-issuer-${index}`} label={t('Pemberi / institusi')} value={item.issuer ?? ''}
              onChange={(value) => setHighlights((list) => list.map((row, idx) => (idx === index ? { ...row, issuer: value } : row)))} />
            <TextField id={`hl-year-${index}`} label={t('Tahun')} value={item.year ?? ''}
              onChange={(value) => setHighlights((list) => list.map((row, idx) => (idx === index ? { ...row, year: value } : row)))} />
            <Button type="button" onClick={() => setHighlights((list) => list.filter((_, idx) => idx !== index))}>{t('Hapus')}</Button>
          </div>
        ))}
        {highlights.length < 6 && (
          <div className="tr-row">
            <Button type="button" onClick={() => setHighlights((list) => [...list, { title: '', issuer: '', year: '' }])}>
              {t('Tambah sorotan')}
            </Button>
          </div>
        )}
      </fieldset>

      <Checkbox id="bio-published" label={t('Tampilkan biografi dan ringkasan latar belakang di profil publik')} checked={published} onChange={setPublished} />
      <p className="tr-muted tr-sys-type-support">{t('Pilihan ini mengatur biografi dan mini CV. Inovasi terbit dan data Kerja Sama mengikuti izin masing-masing.')}</p>
      <div className="tr-row"><Button type="submit" intent="primary" busy={busy}>{t('Simpan profil')}</Button></div>
      {saved && !error ? <Status tone="success" live label={saved.published ? t('Profil disimpan untuk publik') : t('Profil disimpan secara privat')} /> : null}
    </form>
  );
}
