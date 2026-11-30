import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { MediaCard, MediaRow } from '@/components/Media';
import { Chip, ChipRow, EmptyState, Icon } from '@/components/ui';
import { categoryLabel, t, TKey } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { useSettings, useTitleLanguage } from '@/store/settings';
import { allTags, useShelf } from '@/store/shelf';
import { radius, space, TAB_BAR_SPACE, type, useTheme } from '@/theme';
import { CATEGORIES, Category, STATUSES, ShelfItem, Status } from '@/types';

type Sort = 'recent' | 'updated' | 'title' | 'rating' | 'year';
const SORTS: Sort[] = ['recent', 'updated', 'title', 'rating', 'year'];

export default function LibraryScreen() {
  const p = useTheme();
  const params = useLocalSearchParams<{ category?: Category; status?: Status }>();
  const items = useShelf((s) => s.items);
  const lang = useTitleLanguage();
  const view = useSettings((s) => s.libraryView);
  const setView = useSettings((s) => s.setLibraryView);
  const [category, setCategory] = useState<Category | null>(params.category ?? null);
  const [status, setStatus] = useState<Status | null>(params.status ?? null);
  const [tag, setTag] = useState<string | null>(null);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const { width } = useWindowDimensions();

  // Deep links from Home ("See all") update the filters (adjusting state during render).
  const paramKey = `${params.category ?? ''}|${params.status ?? ''}`;
  const [lastParamKey, setLastParamKey] = useState(paramKey);
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    if (params.category) setCategory(params.category);
    if (params.status) setStatus(params.status);
  }

  const tags = useMemo(() => allTags(items), [items]);
  const list = useMemo(() => {
    const filtered = Object.values(items).filter(
      (i) => (!category || i.category === category) && (!status || i.status === status) && (!tag || i.tags?.includes(tag)) && (!ownedOnly || i.owned),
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
        <Chip label={t('library.filterAll')} active={!category} onPress={() => setCategory(null)} />
        {CATEGORIES.map((c) => (
          <Chip key={c} label={categoryLabel(c, true)} active={category === c} onPress={() => setCategory(category === c ? null : c)} />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip
          icon="cube-outline"
          label={t('library.owned')}
          active={ownedOnly}
          count={Object.values(items).filter((i) => i.owned && (!category || i.category === category)).length}
          onPress={() => setOwnedOnly(!ownedOnly)}
        />
        {STATUSES.map((s) => (
          <Chip
            key={s}
            label={t(`status.${s}` as TKey)}
            color={p.status[s]}
            active={status === s}
            count={Object.values(items).filter((i) => i.status === s && (!category || i.category === category)).length}
            onPress={() => setStatus(status === s ? null : s)}
          />
        ))}
      </ChipRow>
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
          accessibilityLabel="Change sort order"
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
