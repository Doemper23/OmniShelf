import { create } from 'zustand';
import { hasBackend, supabase } from './backend';

/**
 * Entitlement layer (freemium / Pro), prepared but switched off.
 *
 * Free (always): unlimited library in every category, search, statuses, ratings,
 * notes, import/export, cloud sync.
 * Pro (phase 2): unlimited custom lists & tags, detailed statistics, visual themes,
 * advanced filtering & sorting.
 *
 * Activation plan: RevenueCat (react-native-purchases, needs a dev build) sells the
 * App Store / Google Play subscriptions; its webhook writes the `entitlements` table
 * server-side; the app reads it here. Screens only ever call `canUse()` / `limitFor()`,
 * so flipping MONETIZATION_ENABLED is the only client change needed.
 */
export const MONETIZATION_ENABLED = false;

export type Plan = 'free' | 'pro';

export type Feature = 'unlimitedLists' | 'unlimitedTags' | 'advancedStats' | 'themes' | 'advancedFilters';

export const FREE_LIMITS = {
  customLists: 3,
  tags: 10,
};

interface EntitlementState {
  plan: Plan;
  expiresAt?: string;
}
export const useEntitlements = create<EntitlementState>(() => ({ plan: 'free' }));

/** Reads the server-side entitlement (written by the store webhook). Safe to call when signed out. */
export async function refreshEntitlements(userId: string | undefined) {
  if (!hasBackend || !userId) return useEntitlements.setState({ plan: 'free', expiresAt: undefined });
  const { data } = await supabase().from('entitlements').select('plan,expires_at').eq('user_id', userId).maybeSingle();
  const active = data && (!data.expires_at || new Date(data.expires_at) > new Date());
  useEntitlements.setState({ plan: active ? (data.plan as Plan) : 'free', expiresAt: data?.expires_at ?? undefined });
}

export function canUse(_feature: Feature): boolean {
  if (!MONETIZATION_ENABLED) return true;
  return useEntitlements.getState().plan === 'pro';
}

/** Numeric limit for a countable feature; Infinity when unlimited. */
export function limitFor(kind: keyof typeof FREE_LIMITS): number {
  const feature: Feature = kind === 'customLists' ? 'unlimitedLists' : 'unlimitedTags';
  return canUse(feature) ? Infinity : FREE_LIMITS[kind];
}
