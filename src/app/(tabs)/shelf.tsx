import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { openItem } from '@/components/Media';
import { PickUp, Rect } from '@/components/PickUp';
import { Measurable, Spine } from '@/components/Spine';
import { Button, Chip, ChipRow, EmptyState } from '@/components/ui';
import { categoryLabel, t, TKey } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { packShelf, ShelfSort, sortForShelf } from '@/lib/physical';
import { useTitleLanguage } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { space, type, useTheme } from '@/theme';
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
  const present = CATEGORIES.filter((c) => owned.some((i) => i.category === c));
  const visible = useMemo(
    () => sortForShelf(owned.filter((i) => !category || i.category === category), sort, (i) => displayTitle(i, lang)),
    [owned, category, sort, lang],
  );

  const contentW = Math.min(width, 960);
  const rowWidth = contentW - space(8) - 24; // gutters + room for a bookend
  const pxPerMm = contentW >= 700 ? 0.85 : 0.8;
  const rows = useMemo(() => packShelf(visible, rowWidth, pxPerMm), [visible, rowWidth, pxPerMm]);

  const pick = (item: ShelfItem) => {
    const node = refs.get(item.id);
    if (!node) return;
    node.measureInWindow((x, y, w, h) => {
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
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
      <ScrollView contentContainerStyle={{ paddingBottom: space(12) }}>
        <View style={{ paddingHorizontal: space(4), paddingTop: space(1), paddingBottom: space(3) }}>
          <Text style={{ ...type.caption, color: p.textMuted }}>
            {t('shelf.subtitle', { count: owned.length })} · {t('shelf.hint')}
          </Text>
        </View>
        <ChipRow>
          {SORTS.map((s) => (
            <Chip key={s} label={t(`shelf.sort.${s}` as TKey)} active={sort === s} onPress={() => setSort(s)} />
          ))}
        </ChipRow>
        {present.length > 1 ? (
          <View style={{ marginTop: space(2) }}>
            <ChipRow>
              <Chip label={t('common.all')} active={!category} onPress={() => setCategory(null)} />
              {present.map((c) => (
                <Chip key={c} label={categoryLabel(c, true)} active={category === c} onPress={() => setCategory(category === c ? null : c)} />
              ))}
            </ChipRow>
          </View>
        ) : null}

        <View style={{ marginTop: space(6), alignSelf: 'center', width: contentW }}>
          {rows.map((row, ri) => {
            const used = row.reduce((n, s) => n + s.width + 1, 0);
            const tallest = Math.max(...row.map((s) => s.height));
            return (
              <View key={ri} style={{ marginBottom: space(7) }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 1, paddingHorizontal: space(4), minHeight: tallest + 10 }}>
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
                  {/* A simple bookend when the row has room left. */}
                  {rowWidth - used > 16 ? (
                    <View style={{ width: 8, height: Math.min(56, tallest * 0.45), marginLeft: 3, backgroundColor: p.textFaint, borderTopLeftRadius: 2, borderTopRightRadius: 6 }} />
                  ) : null}
                </View>
                {/* The board. */}
                <View style={{ marginHorizontal: space(2), height: 10, borderRadius: 3, backgroundColor: p.surfaceAlt, borderTopWidth: 1, borderTopColor: p.border }} />
                <View style={{ marginHorizontal: space(4), height: 8, backgroundColor: p.scheme === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.07)', borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }} />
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
