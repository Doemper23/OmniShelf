import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { displayTitle, secondaryTitle } from '@/lib/languages';
import { useTitleLanguage } from '@/store/settings';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META, ShelfItem } from '@/types';
import { Cover } from './Cover';

export function ItemRow({ item, prefix, right }: { item: ShelfItem; prefix?: ReactNode; right?: ReactNode }) {
  const meta = CATEGORY_META[item.category];
  const lang = useTitleLanguage();
  const title = displayTitle(item, lang);
  const other = secondaryTitle(item, lang);
  return (
    <Pressable
      style={styles.row}
      onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
      accessibilityRole="button"
    >
      {prefix}
      <Cover category={item.category} title={title} coverUrl={item.coverUrl} height={60} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {other ? (
          <Text style={styles.other} numberOfLines={1}>
            {other}
          </Text>
        ) : null}
        <Text style={styles.sub} numberOfLines={1}>
          {[meta.label, item.year, item.creator].filter(Boolean).join(' · ')}
          {item.rating ? `  ${'★'.repeat(item.rating)}` : ''}
        </Text>
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2.5),
    paddingHorizontal: space(4),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.cardBorder,
  },
  title: { color: colors.paper, fontFamily: fonts.serif, fontSize: 16, fontWeight: '600' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  other: { color: colors.paperDim, fontSize: 12, fontStyle: 'italic', marginTop: 1 },
});
