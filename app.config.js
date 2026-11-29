// Build-time overrides on top of app.json.
// OMNISHELF_SINGLE_BUNDLE=1 disables per-route code splitting on web, producing one
// self-contained bundle (used for sandboxed previews that cannot lazy-load chunks).
module.exports = ({ config }) => {
  if (process.env.OMNISHELF_SINGLE_BUNDLE !== '1') return config;
  return {
    ...config,
    plugins: (config.plugins ?? []).map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: { web: false, default: false } }] : p)),
  };
};
