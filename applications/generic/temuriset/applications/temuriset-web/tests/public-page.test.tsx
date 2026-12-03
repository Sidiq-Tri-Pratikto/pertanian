import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PublicPageForm } from '@/features/portfolio/PublicPageForm';
import { TeaserView } from '@/views/subscriptions/TeaserView';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 200 }));

beforeEach(() => {
  fetchMock.mockClear();
  router.refresh.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const TEASER = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Pengering surya untuk kopi',
  summary: 'Pengering tertutup untuk koperasi.',
  sector: 'Pertanian',
  stage: 'PROTOTYPE' as const,
  keywords: [],
  inventor_name: 'Dina Putri',
  published_at: '2026-11-20T10:00:00Z',
  follow_enabled: true,
  field_test_summary: 'Dua siklus pengeringan selesai di satu koperasi.',
  photo: { url: '/api/v1/teasers/inventions/x/photo?v=1', alt: 'Pengering di halaman koperasi', width: 640, height: 480, orientation: 6 },
  content_locale: 'id' as const,
};

const IMAGE_DOCUMENT = {
  id: 'doc-1',
  title: 'Foto prototipe',
  kind: 'evidence',
  versions: [{ number: 2, media_type: 'image/jpeg', size_bytes: 10, sha256: 'x', file_state: 'AVAILABLE', extraction_state: 'NOT_REQUESTED', review_state: 'PROVIDED_UNREVIEWED', created_at: '2026-11-20T10:00:00Z' }],
} as never;

describe('public invention page (spec 051)', () => {
  it('shows the photo at its size, turned as recorded, with the field test and its description', () => {
    render(<TeaserView teaser={TEASER} />);

    const photo = screen.getByRole('img', { name: 'Pengering di halaman koperasi' });
    expect(photo).toHaveAttribute('width', '640');
    expect(photo).toHaveAttribute('height', '480');
    expect(photo.style.transform).toContain('rotate(90deg)');
    expect(photo.parentElement!.style.aspectRatio).toBe('480 / 640');
    expect(screen.getByRole('heading', { name: 'Uji lapangan' })).toBeInTheDocument();
    expect(screen.getByText('Inovator belum menerbitkan kabar perkembangan.')).toBeVisible();
    expect(screen.getByText('Pertanian · Prototipe')).toBeInTheDocument();
  });

  it('shows the public credit and selected funding and returns to the same catalogue results', () => {
    render(<TeaserView locale="en" search={{ q: 'Dina & Rani', page: 2 }} teaser={{
      ...TEASER,
      creator_name: 'Tim Dina dan Rani',
      institution_name: 'Koperasi Mandiri',
      funding: { min: '24000000.00', max: '24000000.00', currency: 'IDR', basis: 'total_period', period: '2026', outcome: 'Pengujian mesin kedua' },
    }} />);

    expect(screen.getByText('Tim Dina dan Rani')).toBeVisible();
    expect(screen.getByText('Koperasi Mandiri')).toBeVisible();
    expect(screen.queryByText(TEASER.inventor_name)).not.toBeInTheDocument();
    expect(screen.getByText(/IDR\s24 million/)).toBeVisible();
    expect(screen.getByText('Pengujian mesin kedua')).toHaveAttribute('lang', 'id');
    expect(screen.getByRole('link', { name: 'Back to catalogue' })).toHaveAttribute('href', '/en/search?q=Dina+%26+Rani&page=2');
    expect(screen.getByRole('link', { name: 'Follow by email' })).toHaveAttribute('href', '#ikuti');
    expect(screen.getByRole('link', { name: 'Review as an investor' })).toHaveAttribute('href', '#detail');
  });

  it('labels content written in English on the Indonesian page', () => {
    render(<TeaserView teaser={{ ...TEASER, content_locale: 'en', photo: null }} />);

    expect(screen.getByText('Ditulis dalam bahasa Inggris')).toBeInTheDocument();
    expect(screen.getByText('Pengering tertutup untuk koperasi.')).toHaveAttribute('lang', 'en');
  });

  it('shows portfolio partnership track record and innovator profile button on public detail', () => {
    render(
      <TeaserView
        teaser={{
          ...TEASER,
          managing_party_id: '22c55624-738c-4ce4-aa1c-98b91494e9ce',
          portfolio_partnership_count: 2,
          saved_count: 6,
          pitching_investor_count: 3,
          supporting_investor_count: 2,
        }}
      />,
    );

    expect(screen.getByText('2 kerja sama di portofolio')).toBeVisible();
    const profileLink = screen.getByRole('link', { name: 'Lihat profil inovator' });
    expect(profileLink).toHaveAttribute(
      'href',
      `/profiles/22c55624-738c-4ce4-aa1c-98b91494e9ce?dari=${encodeURIComponent(`/temuan/${TEASER.id}`)}`,
    );
  });

  it('publishes the page with a photo, a description and the field test, and says it emails no one', async () => {
    const user = userEvent.setup();
    render(<PublicPageForm inventionId="inv-1" actingPartyId="party-1" version={4} page={{ enabled: false }} documents={[IMAGE_DOCUMENT]} />);

    expect(screen.getByText(/tidak mengirim email ke siapa pun/)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Tampilkan halaman publik inovasi ini'));
    await user.type(screen.getByLabelText(/Ringkasan uji lapangan/), 'Dua siklus selesai.');
    await user.selectOptions(screen.getByRole('combobox', { name: /Foto/ }), 'doc-1:2');
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Tulis apa yang terlihat di foto/).length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText(/Apa yang terlihat di foto/), 'Prototipe di meja kerja');
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe('/api/v1/inventions/inv-1/public-page');
    expect(JSON.parse(String(init.body))).toEqual({
      acting_party_id: 'party-1',
      expected_version: 4,
      enabled: true,
      show_pitching_activity: false,
      funding_budget_id: null,
      show_funding_on_public_pages: false,
      field_test: 'Dua siklus selesai.',
      creator_name: null,
      institution_name: null,
      photo: { document_id: 'doc-1', version: 2 },
      photo_alt: 'Prototipe di meja kerja',
      content_locale: 'id',
    });
  });

  it('credits a team and institution only when the owner enters them', async () => {
    const user = userEvent.setup();
    render(<PublicPageForm inventionId="inv-1" actingPartyId="party-1" version={1} page={{ enabled: true }} documents={[]} publishedCreators={['Rani', 'Bima', 'Rani']} />);
    const creator = screen.getByRole('textbox', { name: /Nama pembuat atau tim/ });
    const institution = screen.getByRole('textbox', { name: /Institusi pembuat/ });
    expect(creator).toHaveValue('');
    expect(institution).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Gunakan nama pembuat dari versi terbit' }));
    await user.type(institution, 'Bengkel Kota');
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    const saved = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(saved).toMatchObject({ creator_name: 'Rani, Bima', institution_name: 'Bengkel Kota' });
  });

  it('clears pitching disclosure when the owner withdraws and later republishes the page', async () => {
    const user = userEvent.setup();
    render(<PublicPageForm inventionId="inv-1" actingPartyId="party-1" version={1} page={{ enabled: true, show_pitching_activity: true }} documents={[]} />);
    const pageSwitch = screen.getByRole('checkbox', { name: 'Tampilkan halaman publik inovasi ini' });
    const activity = { name: 'Tampilkan jumlah investor dalam agenda pitching di beranda' };
    expect(screen.getByRole('checkbox', activity)).toBeChecked();
    await user.click(pageSwitch);
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    await screen.findByText('Tersimpan. Halaman publik tidak terlihat.');
    await user.click(pageSwitch);
    expect(screen.getByRole('checkbox', activity)).not.toBeChecked();
  });

  it('lets the owner preview and select one funding need, or withdraw it', async () => {
    const user = userEvent.setup();
    const funding = { budget_id: 'budget-version', outcome: 'Uji alat', min: '7500000.0000', max: '7500000.0000', currency: 'IDR', basis: 'monthly' as const, period: '6 bulan' };
    render(<PublicPageForm inventionId="inv-1" actingPartyId="party-1" version={1} page={{ enabled: true, funding_choices: [funding] }} documents={[]} />);
    const select = screen.getByRole('combobox', { name: /Dana yang dicari/ });
    expect(select).toHaveValue('');
    await user.selectOptions(select, screen.getByRole('option', { name: /Uji alat · Rp7.500.000 · Per bulan · 6 bulan/ }));
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    const body = (index: number) => JSON.parse(String((fetchMock.mock.calls[index] as unknown as [string, RequestInit])[1].body));
    expect(body(0).funding_budget_id).toBe('budget-version');
    expect(body(0).show_funding_on_public_pages).toBe(false);
    await user.click(screen.getByLabelText('Tampilkan juga di katalog dan halaman detail'));
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    expect(body(1).show_funding_on_public_pages).toBe(true);
    await user.selectOptions(select, '');
    await user.click(screen.getByRole('button', { name: 'Simpan halaman publik' }));
    expect(body(2).funding_budget_id).toBeNull();
    expect(body(2).show_funding_on_public_pages).toBe(false);
  });

  it('points to the evidence step when there is no image to choose', () => {
    render(<PublicPageForm inventionId="inv-1" actingPartyId="party-1" version={1} page={{}} documents={[]} />);

    expect(screen.getByRole('link', { name: 'langkah bukti' })).toHaveAttribute('href', '/inventions/inv-1/edit?step=2');
  });
});
