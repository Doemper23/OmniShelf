import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initLocale, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { runEnrichment } from '@/lib/enrich';
import { refreshEntitlements } from '@/lib/monetization';
import { startSync } from '@/lib/sync';
import { useAuth } from '@/store/auth';
import { useShelf } from '@/store/shelf';
import { useTheme } from '@/theme';

initLocale();

export default function RootLayout() {
  const p = useTheme();

  useEffect(() => {
    void useAuth.getState().init();
    const stopSync = startSync();
    const stopEnt = useAuth.subscribe((s) => void refreshEntitlements(s.user?.id));
    // Once the saved library is loaded, quietly fill in missing covers / title variants.
    if (useShelf.persist.hasHydrated()) void runEnrichment();
    const stopHydrate = useShelf.persist.onFinishHydration(() => void runEnrichment());
    track('app_open');
    return () => {
      stopSync();
      stopEnt();
      stopHydrate();
    };
  }, []);

  return (
    <SafeAreaProvider>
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
        <Stack.Screen name="item/[id]" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="list/[id]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: t('profile.settings') }} />
        <Stack.Screen name="import-export" options={{ title: t('profile.importExport') }} />
        <Stack.Screen name="privacy" options={{ title: t('privacy.title') }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal', title: t('auth.title') }} />
      </Stack>
    </SafeAreaProvider>
  );
}
