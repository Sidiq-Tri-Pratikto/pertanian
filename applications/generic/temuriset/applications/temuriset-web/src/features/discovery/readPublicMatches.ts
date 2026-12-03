import type { components } from '@/api/schema.generated';
import { serverGet } from '@/api/server';

/** Read private matches for the innovations on this page in the investor's active context. */
export async function readPublicMatches(actingPartyId: string, ids: string[]): Promise<components['schemas']['HomepageMatchResponse'][]> {
  if (!ids.length) return [];
  const query = new URLSearchParams({ acting_party_id: actingPartyId });
  for (const id of ids) query.append('invention_id', id);
  try {
    const matches = await serverGet<components['schemas']['HomepageMatchResponse'][]>(`/api/v1/homepage/matches?${query}`);
    return matches.filter(match => ids.includes(match.invention_id));
  } catch {
    return [];
  }
}
