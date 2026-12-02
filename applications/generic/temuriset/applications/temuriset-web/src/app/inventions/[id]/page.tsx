import { ApiError } from '@/api/errors';
import { serverGet } from '@/api/server';
import type { DocumentView } from '@/features/documents/model';
import type { MatchResult } from '@/features/discovery/model';
import type { Invention, PublicInvention } from '@/features/portfolio/model';
import type { PublicUpdate } from '@/features/portfolio/PublicUpdatesPanel';
import type { Teaser } from '@/features/subscriptions/api';
import { requireMe } from '@/features/session';
import { InventionView } from '@/views/portfolio/InventionViews';
import { serverLocale, titled } from '@/features/i18n/server';

export const generateMetadata = titled('Inovasi');

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ terbit?: string }> };

async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
    throw error;
  }
}

/** The owner sees draft and history; everyone else sees only the published version. */
export default async function InventionPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [me, locale] = await Promise.all([requireMe(`/inventions/${id}`), serverLocale()]);
  const path = `/api/v1/inventions/${encodeURIComponent(id)}` as const;
  const invention = await orNull(serverGet<Invention>(path));
  const publicView = invention ? null : await orNull(serverGet<PublicInvention>(`${path}/public`));
  const teaser = publicView ? await orNull(serverGet<Teaser>(`/api/v1/teasers/inventions/${encodeURIComponent(id)}`)) : null;
  const documents = invention ? await serverGet<DocumentView[]>('/api/v1/documents') : [];
  const updates = invention?.published ? await serverGet<PublicUpdate[]>(`${path}/updates`) : [];
  const saved = publicView ? (await serverGet<{ subject_type: string; subject_id: string }[]>('/api/v1/saved-items')).some((item) => item.subject_type === 'INVENTION' && item.subject_id === publicView.id) : false;
  const mandateFit = publicView ? (await orNull(serverGet<MatchResult[]>(`${path}/fit`))) ?? [] : [];
  const terbit = Number((await searchParams).terbit);
  return (
    <InventionView
      me={me}
      locale={locale}
      invention={invention ?? undefined}
      publicView={publicView ?? undefined}
      teaser={teaser ?? undefined}
      justPublished={Number.isInteger(terbit) && terbit > 0 ? terbit : undefined}
      saved={saved}
      documents={documents}
      updates={updates}
      mandateFit={mandateFit}
    />
  );
}
