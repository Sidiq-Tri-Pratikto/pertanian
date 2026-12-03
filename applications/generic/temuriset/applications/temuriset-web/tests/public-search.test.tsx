import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApiError } from '@/api/errors';
import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';
import SearchPage from '@/app/cari/page';
import { serverLocale } from '@/features/i18n/server';
import { getMe } from '@/features/session';

import { makeMe, ORGANIZATION_PARTY } from './fixtures';

vi.mock('@/api/server', () => ({ serverGet: vi.fn() }));
vi.mock('@/features/i18n/server', () => ({ serverLocale: vi.fn() }));
vi.mock('@/features/session', async (original) => ({ ...await original<typeof import('@/features/session')>(), getMe: vi.fn() }));
const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const item: components['schemas']['PublicInventionSearchItem'] = {
  id: 'a5447186-a91a-4b32-baaf-b1e8a282fe59',
  content_locale: 'id', title: 'Kebun Bersama', summary: 'Pengairan untuk kebun warga.',
  creator_name: 'Dita & Ana', institution_name: 'Koperasi Mawar', sector: 'Pertanian',
  saved_count: 3, supporting_investor_count: 1,
  photo: { url: '/api/v1/teasers/photo', alt: 'Sensor tanah terpasang', width: 400, height: 200, orientation: 3 },
};
const read = vi.mocked(serverGet);
const locale = vi.mocked(serverLocale);
beforeEach(() => {
  read.mockReset();
  locale.mockResolvedValue('id');
  vi.mocked(getMe).mockReset().mockResolvedValue(null);
  router.refresh.mockClear();
  router.push.mockClear();
});
afterEach(() => { vi.restoreAllMocks(); });

async function open(params: Record<string, string | string[]> = {}) {
  render(await SearchPage({ searchParams: Promise.resolve(params) }));
}

it('opens a shareable guest creator search, preserves the entered name and links to the public innovation', async () => {
  read.mockResolvedValue({ items: [item], has_more: false });
  await open({ q: '   Dita & Ana   ' });
  expect(read.mock.calls).toEqual([['/api/v1/teasers/inventions/search?q=Dita+%26+Ana&page=1']]);
  expect(screen.getByRole('searchbox', { name: 'Cari inovasi atau nama pembuat' })).toHaveValue('Dita & Ana');
  expect(screen.getByRole('search')).toHaveAttribute('action', '/cari');
  expect(screen.getByRole('search')).toHaveAttribute('method', 'get');
  expect(screen.getByRole('heading', { name: 'Hasil untuk “Dita & Ana”' })).toBeVisible();
  expect(screen.getByText('1 inovasi')).toBeVisible();
  expect(screen.getByText('Dita & Ana')).toBeVisible();
  expect(screen.getByText('Koperasi Mawar')).toBeVisible();
  expect(screen.getByRole('img', { name: item.photo!.alt })).toHaveAttribute('data-orientation', '3');
  expect(screen.getByRole('link', { name: 'Lihat inovasi Kebun Bersama' })).toHaveAttribute('href', `/temuan/${item.id}?q=Dita+%26+Ana`);
  const save = screen.getByRole('link', { name: 'Masuk untuk simpan Kebun Bersama' });
  const signIn = new URL(save.getAttribute('href')!, 'http://localhost');
  expect(signIn.pathname).toBe('/start');
  expect(signIn.searchParams.get('masuk')).toBe('1');
  expect(signIn.searchParams.get('kembali')).toBe(`/cari?q=Dita+%26+Ana#inovasi-${item.id}`);
  expect(document.getElementById(`inovasi-${item.id}`)).toHaveAttribute('tabindex', '-1');
  expect(screen.getByRole('link', { name: 'Semua inovasi' })).toHaveAttribute('href', '/cari');
  expect(screen.getByRole('link', { name: /EN/ })).toHaveAttribute('href', '/en/search?q=Dita+%26+Ana');
});

it('shows the declared TKT and only the funding the owner shared with catalogue visitors', async () => {
  const request = { outcome: 'Pengairan', min: '75000000.00', max: '75000000.00', currency: 'IDR', basis: 'monthly', period: '2026' };
  read.mockResolvedValue({ items: [{ ...item, tkt_level: 5, funding: request }], has_more: false });
  await open();
  expect(screen.getByText('Rp75 juta')).toBeVisible();
  expect(screen.getByText('per bulan')).toBeVisible();
  expect(screen.getByText('TKT 5')).toBeVisible();
});

it('preserves the query and locale during pagination and avoids presenting a page count as a total', async () => {
  locale.mockResolvedValue('en');
  read.mockResolvedValue({ items: [item], has_more: true });
  await open({ q: ['Kebun', 'unused'], page: '2' });
  expect(read.mock.calls).toEqual([['/api/v1/teasers/inventions/search?q=Kebun&page=2']]);
  expect(screen.getByRole('search')).toHaveAttribute('action', '/en/search');
  expect(screen.getByRole('link', { name: /View innovation/ })).toHaveAttribute('href', `/en/inventions/${item.id}?q=Kebun&page=2`);
  const save = screen.getByRole('link', { name: 'Sign in to save Kebun Bersama' });
  const signIn = new URL(save.getAttribute('href')!, 'http://localhost');
  expect(signIn.pathname).toBe('/en/start');
  expect(signIn.searchParams.get('kembali')).toBe(`/en/search?q=Kebun&page=2#inovasi-${item.id}`);
  expect(save.nextElementSibling).toBe(screen.getByRole('link', { name: /View innovation/ }));
  expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/en/search?q=Kebun');
  expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/en/search?q=Kebun&page=3');
  expect(screen.getByRole('link', { name: /^ID/ })).toHaveAttribute('href', '/cari?q=Kebun&page=2');
  expect(screen.getByText('Page 2')).toBeVisible();
  expect(screen.queryByText('1 innovation')).not.toBeInTheDocument();
});

it('loads just the active investor party’s visible bookmarks and toggles them by keyboard', async () => {
  const user = userEvent.setup();
  const other = { ...item, id: '34b06a14-4257-48bf-a823-844ff9bb59f9', title: 'Sensor Desa' };
  vi.mocked(getMe).mockResolvedValue(makeMe({ persona: 'mitra', organization: true, actingAsOrganization: true }));
  read.mockResolvedValueOnce({ items: [item, other], has_more: false }).mockResolvedValueOnce([
    { subject_type: 'INVENTION', subject_id: item.id },
    { subject_type: 'PARTNER', subject_id: other.id },
  ]).mockResolvedValueOnce([{ invention_id: other.id, match_percentage: 76, mandate_title: 'Pangan warga',
    breakdown: [{ id: 'sector', status: 'MATCH', score: 100 }] }]);
  const write = vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ error: { code: 'NOT_FOUND', message: 'Sudah dihapus.', recovery: { retryable: false } } }, { status: 404 }));
  await open();
  expect(read).toHaveBeenCalledWith(`/api/v1/saved-items?acting_party_id=${ORGANIZATION_PARTY}&invention_id=${item.id}&invention_id=${other.id}`);
  expect(read).toHaveBeenCalledWith(`/api/v1/homepage/matches?acting_party_id=${ORGANIZATION_PARTY}&invention_id=${item.id}&invention_id=${other.id}`);
  const matchedCard = within(screen.getByRole('heading', { name: 'Sensor Desa' }).closest('li')!);
  await user.click(matchedCard.getByRole('button', { name: /76% cocok/ }));
  expect(matchedCard.getByRole('heading', { name: 'Kecocokan per aspek' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(matchedCard.getByRole('button', { name: /76% cocok/ })).toHaveFocus();
  const saved = screen.getByRole('button', { name: 'Simpan: Kebun Bersama', pressed: true });
  const unsaved = screen.getByRole('button', { name: 'Simpan: Sensor Desa', pressed: false });
  unsaved.focus();
  await user.keyboard('{Enter}');
  saved.focus();
  await user.keyboard(' ');
  const body = JSON.stringify({ acting_party_id: ORGANIZATION_PARTY });
  expect(write).toHaveBeenNthCalledWith(1, `/api/v1/saved-items/INVENTION/${other.id}`, expect.objectContaining({ method: 'PUT', body }));
  expect(write).toHaveBeenNthCalledWith(2, `/api/v1/saved-items/INVENTION/${item.id}`, expect.objectContaining({ method: 'DELETE', body }));
  await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2));
  expect(screen.queryByText('Belum terhapus. Coba lagi.')).toBeNull();
});

it('offers a read-only retry when investor saved status is unavailable', async () => {
  vi.mocked(getMe).mockResolvedValue(makeMe({ persona: 'mitra' }));
  read.mockResolvedValueOnce({ items: [item], has_more: false }).mockRejectedValueOnce(ApiError.unreachable());
  const write = vi.spyOn(globalThis, 'fetch');
  await open();
  const retry = screen.getByRole('button', { name: 'Muat ulang simpanan: Kebun Bersama' });
  expect(retry).not.toHaveAttribute('aria-pressed');
  await userEvent.setup().click(retry);
  expect(router.refresh).toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Lihat inovasi Kebun Bersama' })).toBeVisible();
});

it.each(['unavailable', 'inventor'])('keeps the public catalogue accessible without a login loop for %s sessions', async state => {
  if (state === 'inventor') vi.mocked(getMe).mockResolvedValue(makeMe({ persona: 'inovator' }));
  else vi.mocked(getMe).mockRejectedValue(ApiError.unreachable());
  read.mockResolvedValue({ items: [item], has_more: false });
  await open();
  expect(read).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('link', { name: 'Lihat inovasi Kebun Bersama' })).toBeVisible();
  expect(screen.queryByRole('link', { name: /Masuk untuk simpan/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Simpan:/ })).toBeNull();
});

it('returns from no matches to the public catalogue and resets malformed page numbers', async () => {
  read.mockResolvedValue({ items: [], has_more: false });
  await open({ q: 'Angkasa', page: '2.1' });
  expect(read).toHaveBeenCalledWith('/api/v1/teasers/inventions/search?q=Angkasa&page=1');
  expect(screen.getByRole('heading', { name: 'Inovasi belum ditemukan' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Semua inovasi' })).toHaveAttribute('href', '/cari');
  expect(screen.queryByRole('navigation', { name: 'Halaman hasil' })).not.toBeInTheDocument();
});

it('shows the browse empty state when nothing is public', async () => {
  read.mockResolvedValue({ items: [], has_more: false });
  await open();
  expect(read).toHaveBeenCalledWith('/api/v1/teasers/inventions/search?q=&page=1');
  expect(screen.getByRole('heading', { name: 'Belum ada inovasi publik.' })).toBeVisible();
});

it('shows a labelled default cover and the available credit when the owner has no photo', async () => {
  read.mockResolvedValue({ items: [{ ...item, photo: null, creator_name: null }], has_more: false });
  await open({ next: 'https://example.com' });
  expect(screen.getByRole('heading', { name: 'Katalog inovasi', level: 1 })).toBeVisible();
  expect(screen.getByText('Koperasi Mawar')).toBeVisible();
  expect(screen.getByText('Ilustrasi')).toBeVisible();
  expect(screen.getByRole('presentation')).toHaveAttribute('src', '/innovation-placeholder.webp');
  expect(screen.getByRole('presentation')).toHaveAttribute('alt', '');
  expect(screen.getByText('Belum diumumkan')).toBeVisible();
  expect(screen.queryByText(/Rp\d/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Lihat inovasi Kebun Bersama' })).toHaveAttribute('href', `/temuan/${item.id}`);
});

it('replaces a failed owner photo and displays a newly published version with its original alt', async () => {
  locale.mockResolvedValue('en');
  read.mockResolvedValue({ items: [item], has_more: false });
  const params = { searchParams: Promise.resolve({}) };
  const view = render(await SearchPage(params));
  const original = screen.getByRole('img', { name: item.photo!.alt });
  expect(screen.queryByText('Illustration')).toBeNull();
  fireEvent.error(original);
  expect(screen.getByText('Illustration')).toBeVisible();
  expect(screen.getByRole('presentation')).toHaveAttribute('src', '/innovation-placeholder.webp');
  expect(screen.getByRole('presentation')).not.toHaveAttribute('data-orientation');

  const replacement = { ...item.photo!, url: '/api/v1/teasers/photo?v=2', alt: 'Sensor versi kedua' };
  read.mockResolvedValue({ items: [{ ...item, photo: replacement }], has_more: false });
  view.rerender(await SearchPage(params));
  expect(screen.getByRole('img', { name: replacement.alt })).toHaveAttribute('src', replacement.url);
  expect(screen.queryByText('Illustration')).toBeNull();
});

it('shows the fourth innovation with its own public activity, static portfolio total, and consented funding state', async () => {
  const others = Array.from({ length: 3 }, (_, i) => ({ ...item, id: `product-${i}`, title: `Produk ${i}` }));
  const fourth = { ...item, title: 'Sensor Keempat', saved_count: 6, pitching_investor_count: 0,
    supporting_investor_count: 2, portfolio_partnership_count: 3, funding: null, photo: null };
  read.mockResolvedValueOnce({ items: [...others, fourth], has_more: false });
  await open();
  const cards = screen.getAllByRole('listitem');
  expect(cards).toHaveLength(4);
  const card = within(cards[3]);
  expect(card.getByText('Disimpan 6 pengguna terverifikasi')).toBeInTheDocument();
  expect(card.getByText('0 diskusi investor terjadwal yang dibagikan publik')).toBeInTheDocument();
  expect(card.getByText('Didukung 2 investor')).toBeInTheDocument();
  expect(card.queryByText('—')).toBeNull();
  expect(card.getByText('3 kerja sama di portofolio').closest('details, button')).toBeNull();
  expect(card.getByText('Belum diumumkan')).toBeVisible();
  expect(card.queryByRole('button', { name: /kecocokan/i })).toBeNull();
});

it('confines direct URL parameters to the public API limits and the catalogue route', async () => {
  read.mockResolvedValue({ items: [item], has_more: false });
  await open({ q: '  Dita\0' + 'a'.repeat(160), page: '1e3', next: 'https://example.com' });
  const term = 'Dita' + 'a'.repeat(156);
  expect(read).toHaveBeenCalledWith(`/api/v1/teasers/inventions/search?q=${term}&page=1`);
  expect(screen.getByRole('link', { name: 'Lihat inovasi Kebun Bersama' })).toHaveAttribute('href', `/temuan/${item.id}?q=${term}`);
});

it('can go back from a page emptied by a withdrawn publication', async () => {
  read.mockResolvedValue({ items: [], has_more: false });
  await open({ page: '2' });
  expect(screen.getByRole('heading', { name: 'Halaman ini tidak berisi inovasi.' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Sebelumnya' })).toHaveAttribute('href', '/cari');
});

it('preserves the query, service message and support reference if the search fails', async () => {
  read.mockRejectedValue(new ApiError('UNAVAILABLE', 'Coba lagi nanti.', { retryable: true }, 'req-public'));
  await open({ q: 'Kebun' });
  expect(screen.getByRole('searchbox')).toHaveValue('Kebun');
  expect(screen.getByRole('alert')).toHaveTextContent('Coba lagi nanti.');
  expect(screen.getByRole('alert')).toHaveTextContent('ID referensi: req-public');
  expect(screen.queryByText('Inovasi belum ditemukan')).not.toBeInTheDocument();
});

it('guides a signed-in investor to manage mandates when no catalogue card has a computed match yet', async () => {
  locale.mockResolvedValue('en');
  vi.mocked(getMe).mockResolvedValue(makeMe({ persona: 'mitra' }));
  read.mockResolvedValueOnce({ items: [item], has_more: false })
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ invention_id: item.id, match_percentage: null, mandate_title: null, breakdown: [] }]);
  await open();
  expect(screen.getByText('There is not enough information to estimate a fit with your criteria.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Manage mandates' })).toHaveAttribute('href', '/opportunities');
});
