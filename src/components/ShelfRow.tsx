import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { displayTitle } from '@/lib/languages';
import { useTitleLanguage } from '@/store/settings';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META, Category, ShelfItem } from '@/types';
import { Cover } from './Cover';
import { Plank } from './Plank';

const COVER_HEIGHT = 132;

export function ShelfRow({ category, items }: { category: Category; items: ShelfItem[] }) {
  const meta = CATEGORY_META[category];
  const lang = useTitleLanguage();
  return (
    <View style={styles.row}>
      <View style={styles.labelPlate}>
        <Text style={styles.label}>
          {meta.icon} {meta.plural}
        </Text>
        <Text style={styles.count}>{items.length}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.items}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${displayTitle(item, lang)}, ${meta.label}`}
            onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })}
            style={({ pressed }) => [styles.item, pressed && { transform: [{ translateY: -6 }] }]}
          >
            <Cover category={item.category} title={displayTitle(item, lang)} coverUrl={item.coverUrl} height={COVER_HEIGHT} />
          </Pressable>
        ))}
      </ScrollView>
      <Plank />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginBottom: space(5) },
  labelPlate: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space(2),
    marginLeft: space(4),
    marginBottom: space(2),
    paddingHorizontal: space(2.5),
    paddingVertical: 3,
    borderRadius: 3,
    backgroundColor: colors.brassDark,
    borderWidth: 1,
    borderColor: colors.brass,
  },
  label: { color: colors.paper, fontFamily: fonts.serif, fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  count: { color: colors.paperDim, fontSize: 12 },
  items: { paddingHorizontal: space(4), gap: space(2.5), alignItems: 'flex-end', minHeight: COVER_HEIGHT },
  item: {},
});
