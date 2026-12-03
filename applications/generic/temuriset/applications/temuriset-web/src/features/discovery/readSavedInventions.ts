import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';

/** Read just this page's bookmarks in the investor's active context. Null means the status is unknown. */
export async function readSavedInventions(actingPartyId: string, ids: string[]): Promise<string[] | null> {
  if (!ids.length) return [];
  const query = new URLSearchParams({ acting_party_id: actingPartyId });
  for (const id of ids) query.append('invention_id', id);
  try {
    const saved = await serverGet<components['schemas']['MarkedItem'][]>(`/api/v1/saved-items?${query}`);
    // Previous API releases may return the party's unfiltered list.
    return saved.filter((item) => item.subject_type === 'INVENTION' && ids.includes(item.subject_id)).map((item) => item.subject_id);
  } catch {
    return null;
  }
}
