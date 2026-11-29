/**
 * Monetization seam. Nothing is gated today (MONETIZATION_ENABLED = false), but
 * every premium-candidate feature asks `canUse()` so a paywall can be switched on
 * later without touching screens. Planned implementation: RevenueCat
 * (react-native-purchases) for App Store + Google Play subscriptions, which
 * requires a development build (not Expo Go).
 */
export const MONETIZATION_ENABLED = false;

export type Plan = 'free' | 'pro';

export type Feature =
  | 'cloudSync' // sync shelf across devices (needs backend)
  | 'unlimitedTopLists' // free: top lists for a limited number of categories
  | 'advancedStats' // yearly history, genre/creator breakdowns
  | 'shelfThemes' // alternative wood/colour themes
  | 'export'; // CSV/JSON export & import from Letterboxd/Goodreads

export const FREE_LIMITS = {
  topListCategories: 3,
};

let currentPlan: Plan = 'free';
export const getPlan = () => currentPlan;
export const setPlan = (p: Plan) => {
  currentPlan = p;
};

export function canUse(_feature: Feature): boolean {
  if (!MONETIZATION_ENABLED) return true;
  return currentPlan === 'pro';
}
