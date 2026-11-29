import { Platform } from 'react-native';
import { useSettings } from '@/store/settings';
import { hasBackend, supabase } from './backend';

/**
 * Privacy-first product analytics (GDPR):
 * - opt-in only (`analyticsConsent`, off by default), revocable at any time;
 * - anonymous: a random install id, never the account id, email, titles or notes;
 * - only coarse, whitelisted properties (category, status, source).
 * Events go to the `analytics_events` table (insert-only for clients).
 */
export type AnalyticsEvent =
  | 'app_open'
  | 'search'
  | 'item_added'
  | 'status_changed'
  | 'list_created'
  | 'import_completed'
  | 'export_completed'
  | 'sign_in';

type Props = Partial<Record<'category' | 'status' | 'source' | 'count' | 'method', string | number>>;

const queue: { event: AnalyticsEvent; props: Props; at: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function track(event: AnalyticsEvent, props: Props = {}) {
  const { analyticsConsent } = useSettings.getState();
  if (!analyticsConsent || !hasBackend) return;
  queue.push({ event, props, at: new Date().toISOString() });
  if (queue.length >= 20) void flush();
  else timer ??= setTimeout(() => void flush(), 30_000);
}

export async function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length || !hasBackend) return;
  const batch = queue.splice(0, queue.length);
  const { installId } = useSettings.getState();
  const { error } = await supabase()
    .from('analytics_events')
    .insert(batch.map((e) => ({ install_id: installId, event: e.event, props: e.props, platform: Platform.OS, created_at: e.at })));
  if (error) queue.unshift(...batch.slice(-50)); // keep a bounded backlog for the next try
}

/** Called when consent is withdrawn: drop anything not yet sent. */
export function discardPending() {
  queue.length = 0;
}
