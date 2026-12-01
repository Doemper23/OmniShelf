import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { float, hairline, radius, space, type, useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export const TAB_ICONS: Record<string, [IconName, IconName]> = {
  index: ['home-outline', 'home'],
  library: ['albums-outline', 'albums'],
  shelf: ['library-outline', 'library'],
  lists: ['list-outline', 'list'],
  stats: ['stats-chart-outline', 'stats-chart'],
  profile: ['person-circle-outline', 'person-circle'],
};

/**
 * Floating, translucent tab bar (in the spirit of iOS 26 Liquid Glass): a blurred pill
 * above the content, with the active tab marked by a soft inner capsule.
 */
export interface TabBarEntry {
  key: string;
  name: string;
  label: string;
  focused: boolean;
  onPress: () => void;
}

/** The pill itself, shared by the tab navigator and by detail pages (which sit above it in the stack). */
export function TabBarView({ entries }: { entries: TabBarEntry[] }) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, space(3)), alignItems: 'center' }}>
      <View style={{ borderRadius: radius.pill, overflow: 'hidden', borderWidth: hairline * 2, borderColor: p.border, maxWidth: 520, width: '92%', ...float(p) }}>
        <BlurView intensity={Platform.OS === 'web' ? 40 : 60} tint={p.scheme === 'dark' ? 'dark' : 'light'} style={{ backgroundColor: p.glass }}>
          <View style={{ flexDirection: 'row', padding: 6 }}>
            {entries.map(({ key, name, label, focused, onPress }) => {
              const [off, on] = TAB_ICONS[name] ?? ['ellipse-outline', 'ellipse'];
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={label}
                  onPress={onPress}
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: focused ? (p.scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(12,12,20,0.06)') : 'transparent',
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <Ionicons name={focused ? on : off} size={21} color={focused ? p.text : p.textMuted} />
                  <Text numberOfLines={1} style={{ ...type.caption, fontSize: 10, marginTop: 2, color: focused ? p.text : p.textMuted }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </BlurView>
      </View>
    </View>
  );
}

/**
 * Floating, translucent tab bar (in the spirit of iOS 26 Liquid Glass): a blurred pill
 * above the content, with the active tab marked by a soft inner capsule.
 */
export function GlassTabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  return (
    <TabBarView
      entries={state.routes.map((route, index) => {
        const opts = descriptors[route.key].options;
        const focused = state.index === index;
        return {
          key: route.key,
          name: route.name,
          label: typeof opts.title === 'string' ? opts.title : route.name,
          focused,
          onPress: () => !focused && navigateToTab(route.key),
        };
      })}
    />
  );
}
