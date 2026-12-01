import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaCard, openItem, progressRatio } from '@/components/Media';
import { SearchResults } from '@/components/SearchResults';
import { Artwork } from '@/components/Artwork';
import { Button, EmptyState, Icon, Input, ProgressBar, Section } from '@/components/ui';
import { categoryLabel, t } from '@/i18n';
import { DEMO } from '@/lib/demo';
import { epKey, epLabel, nextEpisode } from '@/lib/episodeLogic';
import { ensureEpisodes } from '@/lib/episodes';
import { displayTitle } from '@/lib/languages';
import { useSearch } from '@/lib/search/useSearch';
import { useTitlePrefs } from '@/store/settings';
import { selectByStatus, useShelf } from '@/store/shelf';
import { hairline, radius, space, TAB_BAR_SPACE, type, useTheme } from '@/theme';
import { Episode, ShelfItem } from '@/types';

export default function HomeScreen() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const search = useSearch(query);
  const items = useShelf((s) => s.items);
  const searching = query.trim().length >= 2;

  const inProgress = useMemo(() => selectByStatus(items, 'in_progress'), [items]);
  // "Next" is for series only: the next unwatched episode of every show being followed.
  const upNext = useMemo(
    () => inProgress.filter((i) => i.category === 'tv').flatMap((i) => { const ep = nextEpisode(i); return ep ? [{ item: i, ep }] : []; }),
    [inProgress],
  );
  // Series without a loaded episode list (added earlier, or a show that may have new episodes) get one in the background.
  useEffect(() => {
    inProgress.filter((i) => i.category === 'tv').forEach((i) => void ensureEpisodes(i.id));
  }, [inProgress]);
  const continuing = useMemo(() => inProgress.filter((i) => i.category !== 'tv' || !i.episodes?.length), [inProgress]);
  const recent = useMemo(() => selectByStatus(items, 'completed').slice(0, 12), [items]);
  const empty = Object.keys(items).length === 0;

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space(4), paddingBottom: TAB_BAR_SPACE }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingHorizontal: space(5), marginBottom: space(4) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <Text style={{ ...type.display, color: p.text }}>{t('app.name')}</Text>
            {DEMO ? (
              <View style={{ paddingHorizontal: space(2.5), paddingVertical: 3, borderRadius: radius.pill, borderWidth: hairline * 2, borderColor: p.border }}>
                <Text style={{ ...type.caption, color: p.textMuted }}>{t('demo.badge')}</Text>
              </View>
            ) : null}
          </View>
          {DEMO && !searching ? <Text style={{ ...type.caption, color: p.textMuted, marginTop: space(1) }}>{t('demo.note')}</Text> : null}
          {!searching && empty ? <Text style={{ ...type.body, color: p.textMuted, marginTop: space(1) }}>{t('app.tagline')}</Text> : null}
        </View>

        <View style={{ paddingHorizontal: space(5), marginBottom: space(4) }}>
          <Input
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder={t('home.searchPlaceholder')}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel={t('home.searchPlaceholder')}
            right={
              query ? (
                <Pressable onPress={() => setQuery('')} accessibilityLabel={t('a11y.clearSearch')} hitSlop={10}>
                  <Icon name="close-circle" size={18} color={p.textFaint} />
                </Pressable>
              ) : undefined
            }
          />
        </View>

        {toast ? (
          <View style={{ marginHorizontal: space(5), marginBottom: space(2), paddingVertical: space(3), paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: p.ink, flexDirection: 'row', gap: space(2), alignItems: 'center' }}>
            <Icon name="checkmark-circle" size={18} color={p.onInk} />
            <Text style={{ ...type.label, color: p.onInk, flex: 1 }}>{toast}</Text>
          </View>
        ) : null}

        {searching ? (
          <SearchResults
            {...search}
            query={query}
            onAdded={(msg) => {
              setToast(msg);
              setQuery('');
              Keyboard.dismiss();
            }}
          />
        ) : empty ? (
          <EmptyState
            icon="library-outline"
            title={t('home.emptyTitle')}
            body={t('home.emptyBody')}
            action={<Button label={t('home.importCta')} variant="secondary" icon="download-outline" onPress={() => router.push('/import-export')} />}
          />
        ) : (
          <>
            {upNext.length ? (
              <Section title={t('home.upNext')} style={{ marginTop: space(2) }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingHorizontal: space(5) }}>
                  {upNext.map(({ item, ep }) => (
                    <NextEpisodeCard key={item.id} item={item} ep={ep} />
                  ))}
                </ScrollView>
              </Section>
            ) : null}

            {continuing.length ? (
              <Section title={t('home.continue')} style={{ marginTop: space(2) }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingHorizontal: space(5) }}>
                  {continuing.map((i) => (
                    <ContinueCard key={i.id} item={i} />
                  ))}
                </ScrollView>
              </Section>
            ) : null}

            {recent.length ? (
              <Section title={t('home.recentlyCompleted')}>
                <Carousel items={recent} showStatus />
              </Section>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** The next episode of a series you follow, with a one-tap "watched". */
function NextEpisodeCard({ item, ep }: { item: ShelfItem; ep: Episode }) {
  const p = useTheme();
  const lang = useTitlePrefs();
  const mark = useShelf((s) => s.markEpisodes);
  return (
    <Pressable
      onPress={() => openItem(item.id)}
      style={({ pressed }) => ({ width: 280, flexDirection: 'row', gap: space(3.5), padding: space(3), borderRadius: radius.lg, backgroundColor: p.surface, borderWidth: hairline * 2, borderColor: p.border, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Artwork category={item.category} title={displayTitle(item, lang)} uri={item.coverUrl} year={item.year} creator={item.creator} width={64} aspect={2 / 3} rounded={radius.sm} />
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <View>
          <Text numberOfLines={1} style={{ ...type.label, color: p.text }}>
            {displayTitle(item, lang)}
          </Text>
          <Text style={{ ...type.caption, color: p.accent, marginTop: 2 }}>{epLabel(ep)}</Text>
          {ep.name ? (
            <Text numberOfLines={2} style={{ ...type.caption, color: p.textMuted }}>
              {ep.name}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <View style={{ flex: 1 }}>{item.progress?.total ? <ProgressBar value={item.progress.current / item.progress.total} /> : null}</View>
          <Pressable
            onPress={() => mark(item.id, [epKey(ep)], true)}
            accessibilityLabel={t('home.watched')}
            hitSlop={8}
            style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: p.ink, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="checkmark" size={18} color={p.onInk} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function Carousel({ items, showStatus }: { items: ShelfItem[]; showStatus?: boolean }) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(128, Math.max(104, (Math.min(width, 720) - space(8)) / 3.3));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(3), paddingHorizontal: space(5) }}>
      {items.slice(0, 20).map((i) => (
        <MediaCard key={i.id} item={i} width={cardW} showStatus={showStatus} />
      ))}
    </ScrollView>
  );
}

/** Wide card for items in progress, with a one-tap "+1" step. */
function ContinueCard({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const lang = useTitlePrefs();
  const setProgress = useShelf((s) => s.setProgress);
  const ratio = progressRatio(item);
  const pr = item.progress;
  const step = pr?.unit === 'percent' ? 10 : 1;
  return (
    <Pressable
      onPress={() => openItem(item.id)}
      style={({ pressed }) => ({ width: 280, flexDirection: 'row', gap: space(3.5), padding: space(3), borderRadius: radius.lg, backgroundColor: p.surface, borderWidth: hairline * 2, borderColor: p.border, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <Artwork category={item.category} title={item.title} uri={item.coverUrl} year={item.year} creator={item.creator} width={64} aspect={2 / 3} rounded={radius.sm} />
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <View>
          <Text numberOfLines={2} style={{ ...type.label, color: p.text }}>
            {displayTitle(item, lang)}
          </Text>
          <Text style={{ ...type.caption, color: p.textMuted, marginTop: 2 }}>
            {pr ? `${t(`unit.${pr.unit}` as 'unit.page', { count: pr.current })}${pr.total ? ` ${t('item.progressOf', { total: pr.total })}` : ''}` : categoryLabel(item.category)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <View style={{ flex: 1 }}>{ratio != null ? <ProgressBar value={ratio} /> : null}</View>
          {pr ? (
            <Pressable
              onPress={() => setProgress(item.id, pr.current + step)}
              accessibilityLabel={t('a11y.increaseProgress')}
              hitSlop={8}
              style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: p.ink, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="add" size={18} color={p.onInk} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
