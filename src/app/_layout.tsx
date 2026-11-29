import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { runEnrichment } from '@/lib/enrich';
import { useShelf } from '@/store/shelf';
import { colors, fonts } from '@/theme';

export default function RootLayout() {
  // Once the saved shelf is loaded, quietly fill in missing covers / title variants.
  useEffect(() => {
    if (useShelf.persist.hasHydrated()) runEnrichment();
    return useShelf.persist.onFinishHydration(() => runEnrichment());
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.wall },
          headerTintColor: colors.paper,
          headerTitleStyle: { fontFamily: fonts.serif },
          contentStyle: { backgroundColor: colors.wall },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="item/[id]" options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings · Import & export' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
