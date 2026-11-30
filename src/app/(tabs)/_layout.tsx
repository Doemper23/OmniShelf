import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { ColorValue } from 'react-native';
import { t } from '@/i18n';
import { useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;
function icon(name: IconName, active: IconName) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? active : name} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const p = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: p.bg },
        headerTintColor: p.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 20 },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: p.bg, borderTopColor: p.border },
        tabBarActiveTintColor: p.text,
        tabBarInactiveTintColor: p.textFaint,
        tabBarLabelStyle: { fontWeight: '600' },
        sceneStyle: { backgroundColor: p.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), headerShown: false, tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="library" options={{ title: t('tabs.library'), tabBarIcon: icon('albums-outline', 'albums') }} />
      <Tabs.Screen name="shelf" options={{ title: t('tabs.shelf'), tabBarIcon: icon('library-outline', 'library') }} />
      <Tabs.Screen name="lists" options={{ title: t('tabs.lists'), tabBarIcon: icon('list-outline', 'list') }} />
      <Tabs.Screen name="stats" options={{ title: t('tabs.stats'), tabBarIcon: icon('stats-chart-outline', 'stats-chart') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
