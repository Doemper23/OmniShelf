import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DEFAULT_LOCALE, setLocale, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { DEMO, demoSeed, demoSeedNeeded } from '@/lib/demo';
import { runEnrichment } from '@/lib/enrich';
import { refreshEntitlements } from '@/lib/monetization';
import { startSync } from '@/lib/sync';
import { useAuth } from '@/store/auth';
import { UI_LANGUAGES, useSettings } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { useTheme } from '@/theme';

export default function RootLayout() {
  const p = useTheme();
  const saved = useSettings((s) => s.uiLanguage);
  const uiLanguage = UI_LANGUAGES.some((l) => l.code === saved) ? saved : DEFAULT_LOCALE;
  // Idempotent global switch; the keyed tree below remounts so every screen re-reads its strings.
  setLocale(uiLanguage);

  useEffect(() => {
    void useAuth.getState().init();
    const stopSync = startSync();
    const stopEnt = useAuth.subscribe((s) => void refreshEntitlements(s.user?.id));
    // Once the saved library is loaded, quietly fill in missing covers / title variants
    // (demo builds have no network: they seed a sample library instead).
    const onHydrated = () => {
      if (!DEMO) return void runEnrichment();
      const empty = Object.keys(useShelf.getState().items).length === 0;
      if (demoSeedNeeded(empty)) {
        // A new sample library replaces the old one (preview data only).
        if (!empty) useShelf.getState().clearAll();
        const seed = demoSeed();
        useShelf.getState().importItems(seed.items, seed.collections);
      }
    };
    if (useShelf.persist.hasHydrated()) onHydrated();
    const stopHydrate = useShelf.persist.onFinishHydration(onHydrated);
    // Sandboxed previews may block storage entirely, so hydration never finishes: seed anyway.
    const demoFallback = DEMO ? setTimeout(() => !useShelf.persist.hasHydrated() && onHydrated(), 1500) : undefined;
    track('app_open');
    return () => {
      stopSync();
      stopEnt();
      stopHydrate();
      if (demoFallback) clearTimeout(demoFallback);
    };
  }, []);

  return (
    <SafeAreaProvider key={uiLanguage}>
      <StatusBar style={p.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: p.bg },
          headerTintColor: p.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: p.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="item/[id]" options={{ title: '' }} />
        <Stack.Screen name="list/[id]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: t('profile.settings') }} />
        <Stack.Screen name="review" options={{ title: t('review.title') }} />
        <Stack.Screen name="import-export" options={{ title: t('profile.importExport') }} />
        <Stack.Screen name="privacy" options={{ title: t('privacy.title') }} />
        <Stack.Screen name="privacy-policy" options={{ title: t('privacy.policyTitle') }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal', title: t('auth.title') }} />
        <Stack.Screen name="account" options={{ title: t('account.editProfile') }} />
        <Stack.Screen name="reset-password" options={{ title: t('auth.resetTitle') }} />
      </Stack>
    </SafeAreaProvider>
  );
}
