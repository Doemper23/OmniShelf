import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { openItem } from '@/components/Media';
import { PickUp, Rect } from '@/components/PickUp';
import { Measurable, Spine } from '@/components/Spine';
import { Button, Chip, ChipRow, EmptyState, Segmented } from '@/components/ui';
import { categoryLabel, t, TKey } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { packShelf, ShelfSort, sortForShelf } from '@/lib/physical';
import { useTitleLanguage } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { space, TAB_BAR_SPACE, type, useTheme } from '@/theme';
import { CATEGORIES, Category, ShelfItem } from '@/types';

const SORTS: ShelfSort[] = ['category', 'creator', 'title', 'color'];

export default function ShelfScreen() {
  const p = useTheme();
  const items = useShelf((s) => s.items);
  const lang = useTitleLanguage();
  const { width } = useWindowDimensions();
  const [sort, setSort] = useState<ShelfSort>('category');
  const [category, setCategory] = useState<Category | null>(null);
  const [picked, setPicked] = useState<{ item: ShelfItem; rect: Rect } | null>(null);
  const [refs] = useState(() => new Map<string, Measurable | null>());

  const owned = useMemo(() => Object.values(items).filter((i) => i.owned), [items]);
  const counts = useMemo(() => CATEGORIES.map((c) => ({ c, n: owned.filter((i) => i.category === c).length })).filter((x) => x.n), [owned]);
  const visible = useMemo(
    () => sortForShelf(owned.filter((i) => !category || i.category === category), sort, (i) => displayTitle(i, lang)),
    [owned, category, sort, lang],
  );

  const contentW = Math.min(width, 960);
  const rowWidth = contentW - space(10);
  const pxPerMm = contentW >= 700 ? 0.85 : 0.8;
  const rows = useMemo(() => packShelf(visible, rowWidth, pxPerMm, 2), [visible, rowWidth, pxPerMm]);

  const pick = (item: ShelfItem) => {
    const node = refs.get(item.id);
    if (!node) return;
    node.measureInWindow((x, y, w, h) => {
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setPicked({ item, rect: { x, y, width: w, height: h } });
    });
  };

  if (!owned.length) {
    return (
      <EmptyState
        icon="library-outline"
        title={t('shelf.emptyTitle')}
        body={t('shelf.emptyBody')}
        action={<Button label={t('tabs.library')} variant="secondary" icon="albums-outline" onPress={() => router.push('/library')} />}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}>
        {/* Summary: what the collection is made of. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(5), paddingHorizontal: space(5), paddingTop: space(1) }}>
          <View>
            <Text style={{ ...type.number, color: p.text }}>{owned.length}</Text>
            <Text style={{ ...type.caption, color: p.textMuted }}>{t('shelf.subtitle', { count: owned.length }).replace(/^\d+\s/, '')}</Text>
          </View>
          {counts.slice(0, 4).map(({ c, n }) => (
            <View key={c}>
              <Text style={{ ...type.number, color: p.textFaint }}>{n}</Text>
              <Text style={{ ...type.caption, color: p.textMuted }}>{categoryLabel(c, n !== 1)}</Text>
            </View>
          ))}
        </View>

        <View style={{ paddingHorizontal: space(5), marginTop: space(6) }}>
          <Segmented<ShelfSort> value={sort} onChange={setSort} options={SORTS.map((s) => ({ value: s, label: t(`shelf.sort.${s}` as TKey) }))} />
        </View>
        {counts.length > 1 ? (
          <View style={{ marginTop: space(3) }}>
            <ChipRow>
              <Chip label={t('common.all')} active={!category} onPress={() => setCategory(null)} />
              {counts.map(({ c, n }) => (
                <Chip key={c} label={categoryLabel(c, true)} count={n} active={category === c} onPress={() => setCategory(category === c ? null : c)} />
              ))}
            </ChipRow>
          </View>
        ) : null}

        <Text style={{ ...type.caption, color: p.textFaint, paddingHorizontal: space(5), marginTop: space(6) }}>{t('shelf.hint')}</Text>

        <View style={{ marginTop: space(4), alignSelf: 'center', width: contentW }}>
          {rows.map((row, ri) => {
            const tallest = Math.max(...row.map((s) => s.height));
            return (
              <View key={ri} style={{ marginBottom: space(10) }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingHorizontal: space(5), minHeight: tallest + 12 }}>
                  {row.map((s) => (
                    <Spine
                      key={s.item.id}
                      ref={(node) => {
                        refs.set(s.item.id, node);
                      }}
                      item={s.item}
                      title={displayTitle(s.item, lang)}
                      width={s.width}
                      height={s.height}
                      hidden={picked?.item.id === s.item.id}
                      onPress={() => pick(s.item)}
                    />
                  ))}
                </View>
                {/* A floating ledge: one fine line and a soft contact shadow. */}
                <View style={{ marginHorizontal: space(3), height: 1, backgroundColor: p.borderStrong }} />
                <LinearGradient
                  colors={[p.scheme === 'dark' ? 'rgba(0,0,0,0.45)' : 'rgba(12,12,20,0.07)', 'rgba(0,0,0,0)']}
                  style={{ marginHorizontal: space(6), height: 14 }}
                />
              </View>
            );
          })}
        </View>
      </ScrollView>

      {picked ? (
        <PickUp
          item={picked.item}
          title={displayTitle(picked.item, lang)}
          origin={picked.rect}
          onClose={() => setPicked(null)}
          onOpen={() => {
            const id = picked.item.id;
            setPicked(null);
            openItem(id);
          }}
        />
      ) : null}
    </View>
  );
}
