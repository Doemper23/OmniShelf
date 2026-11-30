import { Tabs } from 'expo-router';
import { GlassTabBar } from '@/components/GlassTabBar';
import { t } from '@/i18n';
import { type, useTheme } from '@/theme';

export default function TabsLayout() {
  const p = useTheme();
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: p.bg },
        headerTintColor: p.text,
        headerTitleAlign: 'left',
        headerTitleStyle: { ...type.title, fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: p.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), headerShown: false }} />
      <Tabs.Screen name="library" options={{ title: t('tabs.library') }} />
      <Tabs.Screen name="shelf" options={{ title: t('tabs.shelf') }} />
      <Tabs.Screen name="lists" options={{ title: t('tabs.lists') }} />
      <Tabs.Screen name="stats" options={{ title: t('tabs.stats') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
