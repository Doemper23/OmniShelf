import { router, type Href } from 'expo-router';
import { t, TKey } from '@/i18n';
import { TabBarView } from './GlassTabBar';

const TABS: { name: string; href: Href }[] = [
  { name: 'index', href: '/' },
  { name: 'library', href: '/library' },
  { name: 'shelf', href: '/shelf' },
  { name: 'lists', href: '/lists' },
  { name: 'stats', href: '/stats' },
  { name: 'profile', href: '/profile' },
];
const LABEL: Record<string, TKey> = { index: 'tabs.home', library: 'tabs.library', shelf: 'tabs.shelf', lists: 'tabs.lists', stats: 'tabs.stats', profile: 'tabs.profile' };

/** The same floating menu on detail pages (item, list), which are opened above the tab navigator. */
export function DetailTabBar() {
  return (
    <TabBarView
      entries={TABS.map((tab) => ({
        key: tab.name,
        name: tab.name,
        label: t(LABEL[tab.name]),
        focused: false,
        onPress: () => router.navigate(tab.href),
      }))}
    />
  );
}
