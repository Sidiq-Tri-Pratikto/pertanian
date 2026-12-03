import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';

import { ApiError } from '@/api/errors';
import type { components } from '@/api/schema.generated';

import { makeMe, ORGANIZATION } from './fixtures';

// What the service answers to server reads; each test sets who is signed in.
let me: ReturnType<typeof makeMe> | null = null;
let deployed: string[] | null = ['core', 'company_funding'];
let supportRequests: unknown[] = [];
let inventionList: unknown[] = [];
let highlights: components['schemas']['PublicInventionCardResponse'][] = [];
let highlightsError: ApiError | null = null;
let homepageMatches: components['schemas']['HomepageMatchResponse'][] = [];
let homepageMatchReads = 0;
let savedReads: string[] = [];
let savedMarks: { subject_type: string; subject_id: string }[] | null = [];
const HIGHLIGHT_ID = '44a78ffe-f163-4fd6-ad00-5411be387da5';
const HIGHLIGHT: components['schemas']['PublicInventionCardResponse'] = {
  id: HIGHLIGHT_ID,
  title: 'Penyiram tanaman otomatis',
  summary: 'Menghemat air untuk kebun rumah.',
  sector: 'Pertanian',
  content_locale: 'id',
  published_at: '2026-12-01T01:00:00Z',
  saved_count: 3,
  tkt_level: 5,
  creator_name: 'Nina Putri',
  institution_name: 'Koperasi Kebun Warga',
  pitching_investor_count: 1,
  supporting_investor_count: 2,
  is_trending: false,
};
let sessionError: ApiError | null = null;
const cookieJar = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined), delete: vi.fn() }),
  headers: async () => new Headers(),
}));

vi.mock('@/features/capabilities', () => ({ readCapabilities: async () => deployed, readCapabilityManifest: async () => null }));

vi.mock('@/api/server', () => ({
  serverGet: async (path: string) => {
    if (path === '/api/v1/me') {
      if (sessionError) throw sessionError;
      if (!me) throw new ApiError('UNAUTHENTICATED', 'Anda perlu masuk terlebih dahulu.', { retryable: false });
      return me;
    }
    if (path === '/api/v1/teasers/inventions?selection=monthly') {
      if (highlightsError) throw highlightsError;
      return highlights;
    }
    if (path.startsWith('/api/v1/saved-items?')) {
      savedReads.push(path);
      if (!savedMarks) throw ApiError.unreachable();
      return savedMarks;
    }
    if (path.startsWith(`/api/v1/homepage/matches?acting_party_id=${me?.active_party_id}&invention_id=`)) {
      homepageMatchReads += 1;
      return homepageMatches;
    }
    if (path === '/api/v1/me/calendar') return { state: 'off', version: 0 };
    if (path === '/api/v1/reports' || path === '/api/v1/privacy-requests') return [];
    if (path === '/api/v1/profiles/me') return { party_id: me?.active_party_id, bio: '', published: false, version: 1 };
    if (path === '/api/v1/inventions') return inventionList;
    if (path === '/api/v1/inventions/inv-draft') {
      return { id: 'inv-draft', draft: { title: 'Pengering surya', summary: 'Ringkas', problem: 'Basah', solution: '', intended_users: 'Koperasi', stage: 'PROTOTYPE', keywords: [], facts: [], claims: [] } };
    }
    if (path === '/api/v1/support-requests') return supportRequests;
    if (path === '/api/v1/opportunities') return [];
    if (path === '/api/v1/funding-requests') return [];
    if (path.startsWith('/api/v1/pitches?')) return [];
    if (path === '/api/v1/me/queue') return [];
    if (path.startsWith('/api/v1/notifications')) return [];
    if (path.startsWith('/api/v1/discovery?')) {
      const sections = ['relevant', 'new', 'curated'].map((id) => ({ id, title: id, items: [] }));
      return { type: 'partners', sections, filters: {}, next_cursor: null, total_estimate: 0, relaxation: null };
    }
    if (path === `/api/v1/organizations/${ORGANIZATION}/members`) {
      return [{ account_id: 'a', display_name: 'Bima', capabilities: ['manage_members'], version: 1 }];
    }
    if (path === `/api/v1/organizations/${ORGANIZATION}/invitations`) {
      return [{ id: 'i1', email: 'eve@example.com', capabilities: ['schedule'], expires_at: '2026-11-12T02:00:00Z', status: 'pending' }];
    }
    if (path === '/api/v1/invitations/good') {
      return { organization_name: 'Demo Circular Materials Ltd', capabilities: ['edit_portfolio'], expires_at: '2026-11-12T02:00:00Z', status: 'pending' };
    }
    if (path === '/api/v1/invitations/old') {
      return { organization_name: 'Demo Circular Materials Ltd', capabilities: ['edit_portfolio'], expires_at: '2026-11-01T02:00:00Z', status: 'expired' };
    }
    if (path === '/api/v1/invitations/down') throw ApiError.unreachable();
    throw new ApiError('NOT_FOUND', 'Data yang diminta tidak ditemukan.', { retryable: false });
  },
}));

class Redirect extends Error {
  constructor(readonly url: string) {
    super(url);
  }
}

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const RootPage = (await import('@/app/page')).default;
const StartPage = (await import('@/app/start/page')).default;
const CodePage = (await import('@/app/start/kode/page')).default;
const HomePage = (await import('@/app/home/page')).default;
const InventionsPage = (await import('@/app/inventions/page')).default;
const DiscoverPage = (await import('@/app/discover/page')).default;
const OpportunitiesPage = (await import('@/app/opportunities/page')).default;
const PitchesPage = (await import('@/app/pitches/page')).default;
const SettingsPage = (await import('@/app/settings/page')).default;
const InvitationPage = (await import('@/app/undangan/[token]/page')).default;
const ComingSoon = await import('@/app/segera-hadir/[feature]/page');
const NotFound = (await import('@/app/not-found')).default;
const { safeReturn } = await import('@/features/session');

async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
  throw new Error('expected a redirect');
}

beforeEach(() => {
  me = null;
  deployed = ['core', 'company_funding'];
  supportRequests = [];
  inventionList = [];
  highlights = [];
  highlightsError = null;
  homepageMatches = [];
  homepageMatchReads = 0;
  savedReads = [];
  savedMarks = [];
  sessionError = null;
  cookieJar.clear();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a visitor who is not signed in', () => {
  it('starts on the homepage with clear submission and discovery paths', async () => {
    const page = await RootPage();
    await act(async () => { render(page); });

    expect(screen.getByRole('heading', { level: 1, name: 'Temukan inovasi yang ingin Anda dukung' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajukan inovasi' })).toHaveAttribute('href', '/start?kembali=%2Finventions');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', '/start?masuk=1&kembali=%2F');
    expect(screen.getByRole('link', { name: 'Lihat semua katalog' })).toHaveAttribute('href', '/cari');
    expect(await screen.findByText('Belum ada pilihan bulan ini.')).toBeInTheDocument();
  });

  it('shows an opted-in innovation with a localised public link and preserves the author’s language', async () => {
    cookieJar.set('tr_locale', 'en');
    highlights = [{
      ...HIGHLIGHT,
      photo: { url: `/api/v1/teasers/inventions/${HIGHLIGHT_ID}/photo`, alt: 'Penyiram di kebun', width: 800, height: 450 },
      funding: { min: '12500000.25', max: '15000000.00', currency: 'IDR', basis: 'monthly', period: '6 bulan', outcome: 'Uji kebun' },
    }];
    homepageMatches = [{ invention_id: HIGHLIGHT_ID, match_percentage: 72 }];

    const page = await RootPage();
    await act(async () => { render(page); });

    expect(screen.getByRole('heading', { level: 1, name: 'Find an innovation you want to support' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'View full catalogue' })).toHaveAttribute('href', '/en/search');
    expect(screen.getByRole('link', { name: 'Submit an innovation' })).toHaveAttribute('href', '/en/start?kembali=%2Finventions');
    const bookmark = screen.getByRole('link', { name: 'Sign in to save Penyiram tanaman otomatis' });
    expect(bookmark).toHaveAttribute('href', `/en/start?masuk=1&kembali=${encodeURIComponent(`/en#inovasi-${HIGHLIGHT_ID}`)}`);
    expect(bookmark.textContent).toBe('');
    expect(bookmark.nextElementSibling).toBe(screen.getByRole('link', { name: 'View innovation Penyiram tanaman otomatis' }));
    expect(screen.queryByRole('button', { name: /^Save:/i })).toBeNull();
    expect(savedReads).toEqual([]);
    expect(await screen.findByRole('link', { name: 'View innovation Penyiram tanaman otomatis' })).toHaveAttribute('href', `/en/inventions/${HIGHLIGHT_ID}`);
    expect(screen.getByText('Menghemat air untuk kebun rumah.')).toHaveAttribute('lang', 'id');
    expect(screen.getByRole('img', { name: 'Penyiram di kebun' })).toHaveAttribute('src', `/api/v1/teasers/inventions/${HIGHLIGHT_ID}/photo`);
    expect(screen.getByText('IDR 12,500,000.25–IDR 15 million')).toBeInTheDocument();
    expect(screen.getByText('per month')).toBeVisible();
    expect(screen.getByText('Agriculture')).toBeInTheDocument();
    expect(screen.getByText('Saved by 3 verified users')).toBeInTheDocument();
    expect(screen.getByText('Nina Putri').parentElement).toHaveTextContent('Creator · Nina Putri');
    expect(screen.getByText('Koperasi Kebun Warga')).toBeInTheDocument();
    expect(screen.getByText('In talks with 1 investor')).toBeInTheDocument();
    expect(screen.getByText('Backed by 2 investors')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View match/ })).toBeNull();
    expect(screen.queryByText('Funding details')).toBeNull();
    expect(screen.getByText('TKT 5')).toBeInTheDocument();
    expect(screen.queryByText(/72% fit|trending|viral/i)).not.toBeInTheDocument();
    expect(homepageMatchReads).toBe(0);
  });

  it('shows only disclosed credits, renders 0 consistently for discussions without dashes, and opens investor tooltips on hover', async () => {
    highlights = [
      { ...HIGHLIGHT, creator_name: null, pitching_investor_count: 0 },
      { ...HIGHLIGHT, id: 'private', title: 'Antrean Tenang', institution_name: null, tkt_level: null,
        saved_count: 2, pitching_investor_count: 0, supporting_investor_count: 0 },
      { ...HIGHLIGHT, id: 'no-credit', creator_name: null, institution_name: null, pitching_investor_count: 3 },
    ];
    const page = await RootPage();
    await act(async () => { render(page); });
    const [institution, inventor, noCredit] = screen.getAllByRole('listitem').map((card) => within(card));

    expect(institution.getByText('Institusi', { exact: false })).toBeVisible();
    expect(institution.getByText('Koperasi Kebun Warga')).toBeVisible();
    expect(institution.getByText('0 diskusi investor terjadwal yang dibagikan publik')).toBeInTheDocument();
    expect(inventor.getByText('Nina Putri')).toBeVisible();
    expect(inventor.queryByText(/institusi|TKT/)).toBeNull();
    expect(inventor.queryByText('—')).toBeNull();
    expect(screen.queryByText(/Tanda —/)).toBeNull();
    const talksBtn = inventor.getByRole('button', { name: 'Diskusi' });
    const discussions = talksBtn.closest('div')!;
    expect(discussions.querySelector('[aria-hidden]')).toHaveTextContent('0');
    expect(discussions.previousElementSibling).toHaveTextContent('Disimpan');
    expect(discussions.nextElementSibling).toHaveTextContent('Pendukung');
    expect(discussions.parentElement?.children).toHaveLength(3);
    const backersBtn = noCredit.getByRole('button', { name: 'Pendukung' });
    expect(backersBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.mouseEnter(backersBtn.closest('div')!);
    expect(backersBtn).toHaveAttribute('aria-expanded', 'true');
    expect(noCredit.getByRole('tooltip', { name: /Didukung 2 investor/ })).toHaveTextContent('kerja sama pendanaan aktif');
    fireEvent.keyDown(backersBtn.closest('div')!, { key: 'Escape' });
    expect(backersBtn).toHaveAttribute('aria-expanded', 'false');
    expect(noCredit.queryByText(/oleh|institusi/i)).toBeNull();
    expect(noCredit.getByText('Sedang berdiskusi dengan 3 investor')).toBeInTheDocument();
  });

  it('shows a single monthly list in service order when only two innovations qualify', async () => {
    highlights = [HIGHLIGHT, { ...HIGHLIGHT, id: 'second', title: 'Produk kedua', is_trending: true }];
    const page = await RootPage();
    await act(async () => { render(page); });
    const stars = within(screen.getByRole('region', { name: 'Stars of the month' }));
    expect(stars.getByRole('heading', { level: 2 })).toHaveAttribute('lang', 'en');
    expect(stars.getAllByRole('heading', { level: 3 }).map(title => title.textContent)).toEqual([HIGHLIGHT.title, 'Produk kedua']);
    expect(stars.getAllByRole('list')).toHaveLength(1);
    expect(screen.queryByText(/Sedang ramai|Jelajahi juga/)).toBeNull();
  });

  it('keeps the homepage usable when the highlights request fails', async () => {
    highlightsError = new ApiError('SERVICE_UNAVAILABLE', 'Unavailable', { retryable: true }, 'reference-42');

    const page = await RootPage();
    await act(async () => { render(page); });

    expect(screen.getByRole('link', { name: 'Ajukan inovasi' })).toBeInTheDocument();
    expect(await screen.findByText('Daftar inovasi belum bisa dimuat. Coba muat ulang halaman.')).toBeInTheDocument();
    expect(screen.getByText('ID referensi: reference-42')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat semua katalog' })).toHaveAttribute('href', '/cari');
  });

  it('shows the portfolio total as static text, with no disclosure or placeholder for missing history', async () => {
    highlights = [{
      ...HIGHLIGHT, portfolio_partnership_count: 2, portfolio_manager_name: 'Studio Tani',
    }, { ...HIGHLIGHT, id: '88a78ffe-f163-4fd6-ad00-5411be387da5', title: 'Kebun Warga' }];
    const page = await RootPage();
    await act(async () => { render(page); });

    const record = screen.getByText('2 kerja sama di portofolio');
    expect(record.closest('p')).toBeVisible();
    expect(record.closest('a, button, details, [role="button"]')).toBeNull();
    expect(document.querySelector('li[id^="inovasi-"] summary')).toBeNull();
    expect(screen.queryByText(/Studio Tani/)).toBeNull();
    const withoutHistory = screen.getByRole('heading', { name: 'Kebun Warga' }).closest('li')!;
    expect(within(withoutHistory).queryByText(/kerja sama di portofolio/)).toBeNull();
  });

  it('renders numeric 0 for missing or zero counts in English and explains portfolio partnerships on hover', async () => {
    cookieJar.set('tr_locale', 'en');
    const legacy = { ...HIGHLIGHT, portfolio_partnership_count: 1, portfolio_manager_name: null, pitching_investor_count: 0 };
    // Older API releases did not return the supporter count.
    Reflect.deleteProperty(legacy, 'supporting_investor_count');
    highlights = [legacy];
    const page = await RootPage();
    await act(async () => { render(page); });
    const portfolio = screen.getByText('1 portfolio partnership').closest('p')!;
    expect(portfolio).toBeVisible();
    const infoBtn = within(portfolio).getByRole('button', { name: 'About portfolio partnerships' });
    fireEvent.mouseEnter(portfolio);
    expect(infoBtn).toHaveAttribute('aria-expanded', 'true');
    expect(within(portfolio).getByRole('tooltip')).toHaveTextContent('Published partnerships confirmed by both sides');
    expect(screen.queryByText(/^Portfolio manager/)).toBeNull();
    expect(screen.getByText('0 publicly shared scheduled investor talks')).toBeInTheDocument();
    expect(screen.getByText('0 publicly recorded backers')).toBeInTheDocument();
    expect(screen.queryByText('—')).toBeNull();
  });

  it('keeps the public homepage available during a session-service failure', async () => {
    sessionError = ApiError.unreachable();

    const page = await RootPage();
    await act(async () => { render(page); });

    expect(screen.getByRole('heading', { level: 1, name: 'Temukan inovasi yang ingin Anda dukung' })).toBeInTheDocument();
    expect(screen.getByText('Daftar inovasi belum bisa dimuat. Coba muat ulang halaman.')).toBeInTheDocument();
  });

  it('sends guests to the start screen for protected pages', async () => {
    expect(await redirectOf(() => HomePage())).toBe('/start?kembali=%2Fhome');
    expect(await redirectOf(() => SettingsPage({ searchParams: Promise.resolve({}) }))).toBe('/start?kembali=%2Fsettings');
    expect(await redirectOf(() => InvitationPage({ params: Promise.resolve({ token: 'good' }) }))).toBe('/start?kembali=%2Fundangan%2Fgood');
  });

  it('collects a name, email, password and role on sign-up', async () => {
    render((await StartPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Buat akun TemuRiset' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: /Nama/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Email/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Kata sandi/)).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/WIB/)).not.toBeInTheDocument();
    expect(screen.queryByText(/organisasi|institusi/i, { selector: 'label' })).toBeNull();
  });

  it('pre-selects the persona chosen before accounts existed', async () => {
    cookieJar.set('tr_persona', 'mitra');

    render((await StartPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByRole('radio', { name: /Investor/ })).toBeChecked();
  });

  it('offers password sign-in and a code alternative', async () => {
    render((await StartPage({ searchParams: Promise.resolve({ masuk: '1' }) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Masuk ke TemuRiset' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByLabelText(/Kata sandi/)).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('link', { name: 'Masuk dengan kode email' })).toHaveAttribute('href', '/start?masuk=1&metode=kode');
    expect(screen.getByRole('link', { name: 'Daftar' })).toHaveAttribute('href', '/start');
  });

  it('keeps the return address when switching between sign-up and sign-in', async () => {
    render((await StartPage({ searchParams: Promise.resolve({ kembali: '/settings' }) })) as ReactElement);

    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', '/start?masuk=1&kembali=%2Fsettings');
  });

  it('only follows a return address on this site', () => {
    expect(safeReturn('/settings')).toBe('/settings');
    expect(safeReturn('//evil.example')).toBeNull();
    expect(safeReturn('/\\evil.example')).toBeNull();
    expect(safeReturn('https://evil.example')).toBeNull();
    expect(safeReturn(undefined)).toBeNull();
  });
});

describe('a signed-in inventor', () => {
  beforeEach(() => {
    me = makeMe();
  });

  it('opens Beranda, and the start and code screens send it home or back where it was going', async () => {
    expect(await redirectOf(() => RootPage())).toBe('/home');
    expect(await redirectOf(() => StartPage({ searchParams: Promise.resolve({}) }))).toBe('/home');
    expect(await redirectOf(() => StartPage({ searchParams: Promise.resolve({ kembali: '/settings' }) }))).toBe('/settings');
    expect(await redirectOf(() => CodePage())).toBe('/home');
  });

  it('shows an honest empty Beranda with the context in the bar and no service banner', async () => {
    render((await HomePage()) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Beranda' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Bertindak sebagai' })).toHaveDisplayValue('Rani · Pribadi');
    expect(screen.queryByText(/Layanan tersedia|Memeriksa layanan/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Lihat rencana Kerja Sama/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Lihat rencana Akun dan konteks kerja/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Lihat rencana Portofolio inovasi/ })).toBeNull();
  });

  it('offers the one action that fills an empty Beranda', async () => {
    render((await HomePage()) as ReactElement);

    expect(screen.getByRole('link', { name: 'Buka Inovasi Saya' })).toHaveAttribute('href', '/inventions');
  });

  it('resumes an unfinished first draft at its first incomplete step', async () => {
    inventionList = [{ id: 'inv-draft', title: 'Pengering surya', status: 'DRAFT', has_draft: true, published_number: null, version: 1 }];

    render((await HomePage()) as ReactElement);

    expect(screen.getByRole('heading', { name: 'Lanjutkan draf inovasi Anda' })).toBeInTheDocument();
    expect(screen.getByText(/Pengering surya\. Lanjutkan dari langkah 1 dari 4\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Lanjutkan draf/ })).toHaveAttribute('href', '/inventions/inv-draft/edit?step=1');
  });

  it('points an open need at its matches when nothing else waits', async () => {
    supportRequests = [
      { id: 'sr1', status: 'ACTIVE', outcome: 'Validasi prototipe enam bulan', invention_title: 'ClearSpring', budget: { financial: true, min: '20000', max: '30000', currency: 'USD' } },
    ];

    render((await HomePage()) as ReactElement);

    expect(screen.getByRole('heading', { name: 'Temukan investor atau mitra untuk kebutuhan Anda' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Lihat kecocokan/ })).toHaveAttribute('href', '/matches?source=SUPPORT_REQUEST:sr1');
    expect(screen.queryByRole('heading', { name: 'Belum ada yang perlu dikerjakan' })).toBeNull();
  });

  it.each([
    [InventionsPage, 'Inovasi Saya'],
    [DiscoverPage, 'Temukan Investor/Mitra'],
    [OpportunitiesPage, 'Kebutuhan/Mandat'],
  ])('renders %#: %s', async (Page, title) => {
    render((await Page({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  it('lists outgoing pitches', async () => {
    render((await PitchesPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Pitching dan Diskusi' })).toBeInTheDocument();
  });

  it('describes a planned feature without creating anything', async () => {
    render((await ComingSoon.default({ params: Promise.resolve({ feature: 'pemberitahuan-email' }) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Pemberitahuan email' })).toBeInTheDocument();
    expect(screen.getByText(/Tidak ada data yang dibuat atau disimpan/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kembali' })).toHaveAttribute('href', '/home');
    expect(await ComingSoon.generateMetadata({ params: Promise.resolve({ feature: 'pemberitahuan-email' }) })).toEqual({ title: 'Pemberitahuan email' });
  });

  it('sends a shipped feature to its screen and says so for an unknown one', async () => {
    expect(await redirectOf(() => ComingSoon.default({ params: Promise.resolve({ feature: 'akun' }) }))).toBe('/settings');
    expect(await redirectOf(() => ComingSoon.default({ params: Promise.resolve({ feature: 'privasi-laporan' }) }))).toBe('/settings#laporkan');

    render((await ComingSoon.default({ params: Promise.resolve({ feature: 'escrow' }) })) as ReactElement);
    expect(screen.getByRole('heading', { level: 1, name: 'Fitur tidak dikenal' })).toBeInTheDocument();
  });

  it('shows the account, no organization requirement, and every planned feature in settings', async () => {
    render((await SettingsPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByText('rani@example.com · Email terverifikasi')).toBeInTheDocument();
    expect(screen.getByText('Asia/Jakarta')).toBeInTheDocument();
    expect(screen.getByText(/Organisasi tidak wajib/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rencana fitur' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profil publik' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Laporkan masalah' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Lihat rencana Privasi dan laporan/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Permintaan privasi' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Anggota/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeInTheDocument();
  });

  it('confirms joining an organization', async () => {
    render((await SettingsPage({ searchParams: Promise.resolve({ bergabung: '1' }) })) as ReactElement);

    expect(screen.getByText('Anda sudah bergabung dengan organisasi')).toBeInTheDocument();
  });
});

describe('an account acting as its organization', () => {
  beforeEach(() => {
    me = makeMe({ organization: true, actingAsOrganization: true });
  });

  it('lists members and invitations with expiry, and offers to invite and revoke', async () => {
    render((await SettingsPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.getByRole('combobox', { name: 'Bertindak sebagai' })).toHaveDisplayValue('Demo Circular Materials Ltd · Organisasi');
    expect(screen.getByRole('heading', { name: 'Anggota Demo Circular Materials Ltd' })).toBeInTheDocument();
    expect(screen.getByText('Bima')).toBeInTheDocument();
    expect(screen.getByText('eve@example.com', { selector: 'strong' }).parentElement).toHaveTextContent('Menunggu · berlaku sampai 12 Nov 2026');
    expect(screen.getByRole('button', { name: /Cabut undangan\s*untuk eve@example.com/ })).toBeInTheDocument();
    expect(screen.getByText('Mengundang sebagai:', { exact: false })).toHaveTextContent('Demo Circular Materials Ltd · Organisasi');
  });
});

describe('an invitation link', () => {
  beforeEach(() => {
    me = makeMe();
  });

  it('shows the organization, capabilities and expiry before accepting', async () => {
    render((await InvitationPage({ params: Promise.resolve({ token: 'good' }) })) as ReactElement);

    expect(screen.getByText('Demo Circular Materials Ltd')).toBeInTheDocument();
    expect(screen.getByText('Mengubah portofolio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terima undangan' })).toBeInTheDocument();
  });

  it('cannot be accepted once expired', async () => {
    render((await InvitationPage({ params: Promise.resolve({ token: 'old' }) })) as ReactElement);

    expect(screen.queryByRole('button', { name: 'Terima undangan' })).toBeNull();
    expect(screen.getByText('Undangan ini tidak dapat diterima')).toBeInTheDocument();
  });

  it('reveals nothing for another email or an unknown token', async () => {
    render((await InvitationPage({ params: Promise.resolve({ token: 'other' }) })) as ReactElement);

    expect(screen.getByText('Undangan tidak ditemukan')).toBeInTheDocument();
  });

  it('lets an outage reach the error page instead of claiming the invitation is gone', async () => {
    await expect(InvitationPage({ params: Promise.resolve({ token: 'down' }) })).rejects.toMatchObject({ code: 'NETWORK_UNREACHABLE' });
  });
});

describe('a partner', () => {
  beforeEach(() => {
    me = makeMe({ persona: 'mitra' });
  });

  it('sees only one overall score on the homepage and can continue to Jelajahi', async () => {
    const unmatched = { ...HIGHLIGHT, id: '43bc42b0-c868-44b6-8bfc-90df7ad0ef1e', title: 'Sensor kolam', saved_count: 0, tkt_level: null };
    highlights = [HIGHLIGHT, unmatched];
    savedMarks = [
      { subject_type: 'INVENTION', subject_id: HIGHLIGHT_ID },
      { subject_type: 'PARTNER', subject_id: unmatched.id },
    ];
    homepageMatches = [
      {
        invention_id: HIGHLIGHT_ID, match_percentage: 72, mandate_title: 'Mitra kebun',
        breakdown: [
          { id: 'sector', score: 100, status: 'MATCH' },
          { id: 'requirements', score: null, status: 'NOT_APPLICABLE' },
          { id: 'money', score: null, status: 'UNKNOWN' },
          { id: 'topic', score: 0, status: 'MISMATCH' },
        ],
      },
      { invention_id: unmatched.id, match_percentage: null },
    ];

    const page = await RootPage();
    await act(async () => { render(page); });

    expect(screen.getByRole('link', { name: 'Ruang investor' })).toHaveAttribute('href', '/discover?type=inventions');
    expect(screen.getByRole('link', { name: 'Lihat semua katalog' })).toHaveAttribute('href', '/cari');
    expect(savedReads).toEqual([`/api/v1/saved-items?acting_party_id=${me!.active_party_id}&invention_id=${HIGHLIGHT_ID}&invention_id=${unmatched.id}`]);
    const bookmark = screen.getByRole('button', { name: 'Simpan: Penyiram tanaman otomatis', pressed: true });
    expect(bookmark).toHaveAttribute('title', 'Hapus dari simpanan: Penyiram tanaman otomatis');
    expect(bookmark.textContent).toBe('');
    expect(bookmark.nextElementSibling).toBe(screen.getByRole('link', { name: 'Lihat inovasi Penyiram tanaman otomatis' }));
    expect(screen.getByRole('button', { name: 'Simpan: Sensor kolam', pressed: false })).toBeVisible();
    expect(screen.getByText('72% cocok')).toBeInTheDocument();
    expect(screen.getAllByText(/\d+% cocok/)).toHaveLength(1);
    expect(screen.getByText('Sangat sesuai')).toBeVisible();
    expect(screen.getByText('Detail')).toBeVisible();
    expect(screen.getAllByText('Belum diumumkan')).toHaveLength(2);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Disimpan 0 pengguna terverifikasi')).toBeInTheDocument();
    expect(screen.queryByText('TKT 0')).not.toBeInTheDocument();
    expect(homepageMatchReads).toBe(1);
    const toggle = screen.getByRole('button', { name: /Lihat kecocokan/ });
    fireEvent.click(toggle);
    expect(screen.getByRole('heading', { name: 'Kecocokan per aspek' })).toHaveFocus();
    expect(screen.queryByRole('link', { name: `Lihat inovasi ${HIGHLIGHT.title}` })).toBeNull();
    const back = within(screen.getByRole('region', { name: 'Kecocokan per aspek' }));
    for (const value of ['Mitra kebun', '100%', 'Belum diketahui', 'Tidak berlaku', '0%']) {
      expect(back.getByText(value)).toBeInTheDocument();
    }
    fireEvent.keyDown(back.getByRole('button', { name: 'Kembali ke inovasi' }), { key: 'Escape' });
    expect(toggle).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Kembali ke inovasi' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Kelola mandat' })).toBeNull();
  });

  it('keeps the innovation and its funding available when private saves cannot load', async () => {
    savedMarks = null;
    highlights = [HIGHLIGHT];
    const page = await RootPage();
    await act(async () => { render(page); });
    expect(screen.getByRole('link', { name: 'Lihat inovasi Penyiram tanaman otomatis' })).toBeVisible();
    expect(screen.getByRole('button', { name: /Muat ulang simpanan/ })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Masuk untuk simpan/ })).toBeNull();
    expect(screen.getByText('Kecocokan dengan kriteria Anda belum bisa dihitung.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Kelola mandat' })).toHaveAttribute('href', '/opportunities');
  });

  it('can open Jelajahi separately', async () => {
    render((await DiscoverPage({ searchParams: Promise.resolve({}) })) as ReactElement);
    expect(screen.getByRole('heading', { level: 1, name: 'Jelajahi' })).toBeInTheDocument();
  });

  it('reads incoming and discussion boxes', async () => {
    render((await PitchesPage({ searchParams: Promise.resolve({ box: 'diskusi' }) })) as ReactElement);

    expect(screen.getByRole('heading', { level: 1, name: 'Diskusi dan Jadwal' })).toBeInTheDocument();
  });
});

describe('features of optional capabilities', () => {
  beforeEach(() => {
    me = makeMe();
  });

  it('lists organization review only where the deployment runs it', async () => {
    deployed = ['core', 'company_funding', 'organization_review'];
    const { unmount } = render((await SettingsPage({ searchParams: Promise.resolve({}) })) as ReactElement);
    expect(screen.getByRole('heading', { name: 'Tinjauan organisasi' })).toBeInTheDocument();
    unmount();

    deployed = ['core', 'company_funding'];
    render((await SettingsPage({ searchParams: Promise.resolve({}) })) as ReactElement);
    expect(screen.queryByRole('heading', { name: 'Tinjauan organisasi' })).toBeNull();
  });

  it('sends shipped company funding to its screen, and hides it in a project-support-only deployment', async () => {
    expect(await redirectOf(() => ComingSoon.default({ params: Promise.resolve({ feature: 'pendanaan-perusahaan' }) }))).toBe('/support-requests#pendanaan');

    deployed = ['core'];
    render((await ComingSoon.default({ params: Promise.resolve({ feature: 'pendanaan-perusahaan' }) })) as ReactElement);
    expect(screen.getByRole('heading', { level: 1, name: 'Fitur tidak dikenal' })).toBeInTheDocument();
  });

  it('offers no optional feature when the manifest cannot be read', async () => {
    deployed = null;

    render((await SettingsPage({ searchParams: Promise.resolve({}) })) as ReactElement);

    expect(screen.queryByRole('link', { name: /Lihat rencana Tinjauan organisasi/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Lihat profil publik' })).toBeInTheDocument();
  });
});

describe('unknown addresses', () => {
  it('offer a way back', async () => {
    render((await NotFound()) as ReactElement);

    expect(screen.getByRole('link', { name: 'Kembali ke awal' })).toHaveAttribute('href', '/');
  });
});
