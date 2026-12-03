import axe from 'axe-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ApiError } from '@/api/errors';
import { PartnershipConsent } from '@/components/tr/PartnershipConsent';
import { RelationshipError } from '@/features/relationships/RelationshipError';
import type { Partnership } from '@/features/relationships/model';
import { PublicProfileView } from '@/views/relationships/PublicProfileView';

const relationship: Partnership = {
  id: 'relationship', pitch_id: 'pitch', type: 'PROJECT', contested: false, invention_ids: [],
  parties: [{ party_id: 'rani', name: 'Rani' }, { party_id: 'mitra', name: 'Mitra A' }],
  current: {
    number: 2, status: 'PENDING_COUNTERPARTY', values: { name: 'Uji lapangan' },
    ceiling: ['name', 'amount'], checksum: 'checksum', proposed_by_party_id: 'rani', note: '', created_at: '2026-12-01',
    confirmations: [{ party_id: 'mitra', subset: ['name'], confirmed_at: '2026-12-01' }],
  },
  versions: [], restrictions: [], effective: { version: null, fields: [], values: {} }, allowed_actions: ['confirm'],
};

it('keeps public consent opt-in and does not infer a public field from one confirmation', async () => {
  const toggle = vi.fn();
  const { container, rerender } = render(
    <PartnershipConsent record={relationship} actingPartyId="rani" selected={[]} onToggle={toggle} />,
  );
  expect(screen.getByText('Menunggu konfirmasi')).toBeVisible();
  expect(screen.queryByText('Dikonfirmasi kedua pihak')).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Nama Kerja Sama' })).not.toBeChecked();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Nama Kerja Sama' }));
  expect(toggle).toHaveBeenCalledWith('name', true);
  expect(screen.queryByText('Tampil di publik')).not.toBeInTheDocument();
  expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false }, 'landmark-unique': { enabled: false } } })).violations).toEqual([]);

  rerender(<PartnershipConsent record={{ ...relationship, current: {
    ...relationship.current, status: 'CONFIRMED',
    confirmations: [...relationship.current.confirmations, { party_id: 'rani', subset: ['name'], confirmed_at: '2026-12-01' }],
  } }} actingPartyId="rani" selected={['name']} onToggle={toggle} />);
  expect(screen.getByText('Dikonfirmasi kedua pihak')).toBeVisible();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByText('Tampil di publik')).not.toBeInTheDocument();
});

it('renders only projected public fields and omits private counterpart links', async () => {
  const { container } = render(<PublicProfileView profile={{
    party_id: 'rani', name: 'Rani', bio: null, inventions: [], nothing_published: false,
    relationships: [{ id: 'relationship', role: 'Mitra proyek', counterpart_name: null,
      counterpart_party_id: null, fields: { scope: 'Validasi prototipe enam bulan' }, inventions: [] }],
  }} />);
  expect(screen.getByText('Validasi prototipe enam bulan')).toBeVisible();
  expect(screen.queryByText('Jumlah dana')).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Mitra A' })).not.toBeInTheDocument();
  expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false }, 'landmark-unique': { enabled: false } } })).violations).toEqual([]);
});

it('renders innovator KPI stats, structured mini CV, portfolio cards, and back link cleanly', async () => {
  const { container } = render(
    <PublicProfileView
      backHref="/temuan/inv-1"
      profile={{
        party_id: 'alya',
        name: 'Alya Prameswari',
        bio: 'Peneliti aksesibilitas perkotaan bersama komunitas disabilitas.',
        cv: {
          headline: 'Lead Product Engineer · Teknologi Aksesibilitas',
          location: 'Surakarta, Jawa Tengah',
          current_role: 'Lead Product Engineer',
          current_organization: 'Studio Akses Kota',
          expertise: ['Aksesibilitas Kota', 'Pemetaan GIS'],
          experience: [
            { role: 'Lead Product Engineer', organization: 'Studio Akses Kota', period: '2023 – Sekarang', summary: 'Memimpin pemetaan rute bebas tangga.' },
          ],
          education: [
            { degree: 'S2 Teknik Informatika', institution: 'Universitas Muhammadiyah Surakarta', year: '2022', field: 'Sistem Informasi Geografis' },
          ],
          highlights: [
            { title: 'Hibah Inovasi Sosial', issuer: 'Kemendikbudristek', year: '2025' },
          ],
        },
        stats: {
          published_inventions_count: 4,
          in_talk_inventions_count: 1,
          active_investor_talks_count: 3,
          deal_count: 2,
          supporting_investors_count: 2,
          total_saved_count: 12,
          tkt_min: 5,
          tkt_max: 6,
          sectors: ['Mobilitas dan aksesibilitas'],
          stages: ['PROTOTYPE'],
        },
        inventions: [
          {
            id: 'inv-1',
            title: 'RuteRamah',
            role: 'Pengelola inovasi',
            summary: 'Peta jalur bebas tangga untuk pengguna kursi roda.',
            sector: 'Mobilitas dan aksesibilitas',
            stage: 'PROTOTYPE',
            tkt_level: 5,
            public_page_enabled: true,
            saved_count: 6,
            pitching_investor_count: 3,
            supporting_investor_count: 2,
          },
        ],
        relationships: [],
        nothing_published: false,
      }}
    />,
  );

  expect(screen.getByRole('link', { name: 'Kembali ke inovasi' })).toHaveAttribute('href', '/temuan/inv-1');
  expect(screen.getByText('Proyek terbit')).toBeVisible();
  expect(screen.getByText('Sedang diskusi investor')).toBeVisible();
  expect(screen.getByText('3 investor aktif')).toBeVisible();
  expect(screen.getByText('Kerja sama / Deal')).toBeVisible();
  expect(screen.getByText('2 investor pendukung')).toBeVisible();
  expect(screen.getByText('S2 Teknik Informatika')).toBeVisible();
  expect(screen.getByText('Universitas Muhammadiyah Surakarta')).toBeVisible();
  expect(screen.getByText('Hibah Inovasi Sosial')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Lihat inovasi' })).toHaveAttribute('href', '/temuan/inv-1');
  expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false }, 'landmark-unique': { enabled: false } } })).violations).toEqual([]);
});

it('focuses validation feedback and links it to the editable field', () => {
  const failure = new ApiError('VALIDATION_FAILED', 'Periksa cakupan', { retryable: false }, 'ref-j05', {
    details: [{ loc: ['body', 'values', 'scope'], msg: 'Cakupan wajib diisi.' }],
  });
  render(<RelationshipError error={{ failure, attempt: 1 }} prefix="ubah" />);

  expect(screen.getByRole('group', { name: 'Periksa cakupan' })).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Cakupan wajib diisi.' })).toHaveAttribute('href', '#ubah-scope');
  expect(screen.getByText('ID referensi: ref-j05')).toBeVisible();
});
