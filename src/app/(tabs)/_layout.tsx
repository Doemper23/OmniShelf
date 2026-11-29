import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { ColorValue } from 'react-native';
import { colors, fonts } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.wall },
        headerTintColor: colors.paper,
        headerTitleStyle: { fontFamily: fonts.serif, fontSize: 20 },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.wallLight, borderTopColor: colors.cardBorder },
        tabBarActiveTintColor: colors.brass,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.wall },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Shelf', headerShown: false, tabBarIcon: icon('library') }} />
      <Tabs.Screen name="top" options={{ title: 'Top 10', tabBarIcon: icon('trophy') }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats', tabBarIcon: icon('stats-chart') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}
