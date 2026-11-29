import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ItemRow } from '@/components/ItemRow';
import { selectList, useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORIES, CATEGORY_META, Category, Status } from '@/types';

export default function ProfileScreen() {
  const items = useShelf((s) => s.items);
  const [category, setCategory] = useState<Category | null>(null);
  const [status, setStatus] = useState<Status>('want');
  const list = useMemo(() => selectList(items, status, category ?? undefined), [items, status, category]);

  const counts = useMemo(() => {
    const all = Object.values(items);
    return CATEGORIES.map((c) => ({
      c,
      want: all.filter((i) => i.category === c && i.status === 'want').length,
      done: all.filter((i) => i.category === c && i.status === 'done').length,
    }));
  }, [items]);

  const doneLabel = category ? CATEGORY_META[category].doneVerb : 'Finished';

  return (
    <FlatList
      data={list}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => <ItemRow item={item} />}
      ListHeaderComponent={
        <View>
          <View style={styles.grid}>
            {counts.map(({ c, want, done }) => (
              <Pressable
                key={c}
                style={[styles.tile, category === c && styles.tileActive]}
                onPress={() => setCategory(category === c ? null : c)}
              >
                <Text style={styles.tileIcon}>{CATEGORY_META[c].icon}</Text>
                <Text style={styles.tileLabel}>{CATEGORY_META[c].plural}</Text>
                <Text style={styles.tileNums}>
                  {want} on shelf · {done} {CATEGORY_META[c].doneVerb.toLowerCase()}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.segment}>
            {(['want', 'done'] as const).map((s) => (
              <Pressable key={s} style={[styles.seg, status === s && styles.segActive]} onPress={() => setStatus(s)}>
                <Text style={[styles.segText, status === s && styles.segTextActive]}>
                  {s === 'want' ? 'On the shelf' : doneLabel}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>Nothing here yet.</Text>}
      contentContainerStyle={{ paddingBottom: space(10) }}
    />
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), padding: space(4) },
  tile: {
    width: '31.5%',
    flexGrow: 1,
    minWidth: 100,
    backgroundColor: colors.card,
    borderRadius: 8,
    padding: space(3),
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  tileActive: { borderColor: colors.brass },
  tileIcon: { fontSize: 20 },
  tileLabel: { color: colors.paper, fontFamily: fonts.serif, fontWeight: '700', marginTop: space(1) },
  tileNums: { color: colors.muted, fontSize: 11, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    marginHorizontal: space(4),
    marginVertical: space(2),
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  seg: { flex: 1, padding: space(2.5), alignItems: 'center' },
  segActive: { backgroundColor: colors.card },
  segText: { color: colors.muted, fontWeight: '600' },
  segTextActive: { color: colors.brass },
  empty: { color: colors.muted, textAlign: 'center', marginTop: space(8) },
});
