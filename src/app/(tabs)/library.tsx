import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { MediaCard, MediaRow } from '@/components/Media';
import { Chip, ChipRow, EmptyState, Icon } from '@/components/ui';
import { categoryLabel, statusLabel, t, TKey } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { useSettings, useTitlePrefs } from '@/store/settings';
import { needsReview } from '@/lib/review';
import { allTags, useShelf } from '@/store/shelf';
import { radius, space, TAB_BAR_SPACE, type, useTheme } from '@/theme';
import { CATEGORIES, Category, ShelfItem, Status, statusesFor } from '@/types';

type Sort = 'recent' | 'updated' | 'title' | 'rating' | 'year';
const SORTS: Sort[] = ['recent', 'updated', 'title', 'rating', 'year'];

export default function LibraryScreen() {
  const p = useTheme();
  const params = useLocalSearchParams<{ category?: Category; status?: Status }>();
  const items = useShelf((s) => s.items);
  const lang = useTitlePrefs();
  const view = useSettings((s) => s.libraryView);
  const setView = useSettings((s) => s.setLibraryView);
  // The media are too different to mix: one category at a time, the last one opened by default.
  const savedCategory = useSettings((s) => s.libraryCategory);
  const saveCategory = useSettings((s) => s.setLibraryCategory);
  const [category, setCategoryState] = useState<Category>(params.category ?? savedCategory);
  const [status, setStatus] = useState<Status | null>(params.status ?? null);
  const setCategory = (c: Category) => {
    setCategoryState(c);
    saveCategory(c);
    if (status && !statusesFor(c).includes(status)) setStatus(null);
    setTag(null);
  };
  const [tag, setTag] = useState<string | null>(null);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const { width } = useWindowDimensions();

  // Deep links from Home ("See all") update the filters (adjusting state during render).
  const paramKey = `${params.category ?? ''}|${params.status ?? ''}`;
  const [lastParamKey, setLastParamKey] = useState(paramKey);
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    if (params.category) setCategoryState(params.category);
    if (params.status) setStatus(params.status);
  }

  // Tags are shown for the open category only.
  const reviewCount = useMemo(() => Object.values(items).filter(needsReview).length, [items]);
  const tags = useMemo(() => allTags(Object.fromEntries(Object.entries(items).filter(([, i]) => i.category === category))), [items, category]);
  const list = useMemo(() => {
    const filtered = Object.values(items).filter(
      (i) => i.category === category && (!status || i.status === status) && (!tag || i.tags?.includes(tag)) && (!ownedOnly || i.owned),
    );
    const cmp: Record<Sort, (a: ShelfItem, b: ShelfItem) => number> = {
      recent: (a, b) => b.addedAt - a.addedAt,
      updated: (a, b) => b.updatedAt - a.updatedAt,
      title: (a, b) => displayTitle(a, lang).localeCompare(displayTitle(b, lang)),
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    };
    return filtered.sort(cmp[sort]);
  }, [items, category, status, tag, ownedOnly, sort, lang]);

  const contentW = Math.min(width, 900);
  const columns = Math.max(3, Math.floor((contentW - space(8) + space(3)) / (112 + space(3))));
  const cardW = (contentW - space(8) - space(3) * (columns - 1)) / columns;

  const header = (
    <View style={{ gap: space(3), paddingTop: space(2), paddingBottom: space(3) }}>
      <ChipRow>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={categoryLabel(c, true)} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip
          icon="cube-outline"
          label={t('library.owned')}
          active={ownedOnly}
          count={Object.values(items).filter((i) => i.owned && i.category === category).length}
          onPress={() => setOwnedOnly(!ownedOnly)}
        />
        {statusesFor(category).map((s) => (
          <Chip
            key={s}
            label={statusLabel(s, category)}
            color={p.status[s]}
            active={status === s}
            count={Object.values(items).filter((i) => i.status === s && i.category === category).length}
            onPress={() => setStatus(status === s ? null : s)}
          />
        ))}
      </ChipRow>
      {reviewCount ? (
        <ChipRow>
          <Chip icon="alert-circle-outline" label={t('review.count', { count: reviewCount })} onPress={() => router.push('/review')} />
        </ChipRow>
      ) : null}
      {tags.length ? (
        <ChipRow>
          {tags.map(({ tag: tg, count }) => (
            <Chip key={tg} label={`#${tg}`} count={count} active={tag === tg} onPress={() => setTag(tag === tg ? null : tg)} />
          ))}
        </ChipRow>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), gap: space(2) }}>
        <Pressable
          onPress={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length])}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5), flex: 1 }}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.changeSort')}
        >
          <Icon name="swap-vertical" size={16} color={p.textMuted} />
          <Text style={{ ...type.label, color: p.textMuted }}>{t(`library.sort.${sort}` as TKey)}</Text>
          <Text style={{ ...type.caption, color: p.textFaint }}>· {t('common.items', { count: list.length })}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', backgroundColor: p.surfaceAlt, borderRadius: radius.sm, padding: 2 }}>
          {(['grid', 'list'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => setView(v)}
              accessibilityLabel={t(`library.view.${v}` as TKey)}
              style={{ padding: 6, borderRadius: radius.sm - 2, backgroundColor: view === v ? p.surface : 'transparent' }}
            >
              <Icon name={v === 'grid' ? 'grid-outline' : 'list-outline'} size={16} color={view === v ? p.text : p.textFaint} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: t('library.title') }} />
      <FlatList
        key={view === 'grid' ? `grid-${columns}` : 'list'}
        data={list}
        keyExtractor={(i) => i.id}
        numColumns={view === 'grid' ? columns : 1}
        ListHeaderComponent={header}
        columnWrapperStyle={view === 'grid' ? { gap: space(3), paddingHorizontal: space(5) } : undefined}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE, gap: view === 'grid' ? space(5) : 0 }}
        renderItem={({ item }) => (view === 'grid' ? <MediaCard item={item} width={cardW} showStatus /> : <MediaRow item={item} />)}
        ListEmptyComponent={<EmptyState icon="albums-outline" title={t('library.empty')} />}
      />
    </>
  );
}
