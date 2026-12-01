/** Who runs the service. Public: shown in the privacy policy. Set in the build environment (see .env.example). */
export const OPERATOR_NAME = process.env.EXPO_PUBLIC_OPERATOR_NAME?.trim() ?? '';
export const CONTACT_EMAIL = process.env.EXPO_PUBLIC_CONTACT_EMAIL?.trim() ?? '';
export const policyReady = !!(OPERATOR_NAME && CONTACT_EMAIL);

/** Public address of the policy (store listings need one). Web builds serve it from their own origin. */
export const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ?? 'https://omnishelf.pages.dev/privacy-policy';
export const POLICY_UPDATED = '2026. december 2.';
