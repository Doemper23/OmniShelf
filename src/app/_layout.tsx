import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors, fonts } from '@/theme';

export default function RootLayout() {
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
      </Stack>
    </SafeAreaProvider>
  );
}
