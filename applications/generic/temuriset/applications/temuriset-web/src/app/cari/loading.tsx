import { messagesFor } from '@/features/i18n/messages';
import { serverLocale } from '@/features/i18n/server';

export default async function Loading() {
  return (
    <main className="tr-root tr-page">
      <p className="tr-section" role="status">{messagesFor(await serverLocale()).homepage.loading}</p>
    </main>
  );
}
