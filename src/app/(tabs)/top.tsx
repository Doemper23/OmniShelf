import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ItemRow } from '@/components/ItemRow';
import { TOP_LIST_SIZE, useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META, Category } from '@/types';

export default function TopScreen() {
  const [category, setCategory] = useState<Category>('movie');
  const items = useShelf((s) => s.items);
  const ids = useShelf((s) => s.topLists[category]);
  const { addToTop, removeFromTop, moveInTop } = useShelf.getState();
  const meta = CATEGORY_META[category];

  const ranked = useMemo(() => (ids ?? []).map((id) => items[id]).filter(Boolean), [ids, items]);
  // Finished items first (you rank what you know), best rated first.
  const candidates = useMemo(
    () =>
      Object.values(items)
        .filter((i) => i.category === category && !(ids ?? []).includes(i.id))
        .sort((a, b) => Number(b.status === 'done') - Number(a.status === 'done') || (b.rating ?? 0) - (a.rating ?? 0)),
    [items, ids, category],
  );
  const full = ranked.length >= TOP_LIST_SIZE;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space(10) }}>
      <CategoryPicker value={category} onChange={(c) => c && setCategory(c)} />
      <Text style={styles.heading}>
        Your Top {TOP_LIST_SIZE} {meta.plural}
      </Text>

      {ranked.length === 0 ? (
        <Text style={styles.empty}>No ranking yet. Add {meta.plural.toLowerCase()} from your library below.</Text>
      ) : (
        ranked.map((item, i) => (
          <ItemRow
            key={item.id}
            item={item}
            prefix={<Text style={[styles.rank, i < 3 && styles.podium]}>{i + 1}</Text>}
            right={
              <View style={styles.controls}>
                <IconBtn name="chevron-up" label="Move up" disabled={i === 0} onPress={() => moveInTop(category, item.id, -1)} />
                <IconBtn
                  name="chevron-down"
                  label="Move down"
                  disabled={i === ranked.length - 1}
                  onPress={() => moveInTop(category, item.id, 1)}
                />
                <IconBtn name="close" label="Remove from Top 10" onPress={() => removeFromTop(category, item.id)} />
              </View>
            }
          />
        ))
      )}

      <Text style={styles.subheading}>{full ? 'List is full — remove one to add another' : 'Add from your library'}</Text>
      {candidates.length === 0 ? (
        <Text style={styles.empty}>Put some {meta.plural.toLowerCase()} on your shelf first.</Text>
      ) : (
        candidates.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            right={<IconBtn name="add-circle" label="Add to Top 10" disabled={full} onPress={() => addToTop(item.id)} />}
          />
        ))
      )}
    </ScrollView>
  );
}

function IconBtn({
  name,
  label,
  onPress,
  disabled,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} hitSlop={6} style={{ padding: 4 }}>
      <Ionicons name={name} size={22} color={disabled ? colors.cardBorder : colors.brass} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { color: colors.paper, fontFamily: fonts.serif, fontSize: 22, fontWeight: '700', padding: space(4), paddingBottom: space(2) },
  subheading: {
    color: colors.paperDim,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    padding: space(4),
    paddingTop: space(8),
  },
  rank: { color: colors.muted, fontFamily: fonts.serif, fontSize: 20, fontWeight: '700', width: 26, textAlign: 'center' },
  podium: { color: colors.brass },
  controls: { flexDirection: 'row' },
  empty: { color: colors.muted, paddingHorizontal: space(4) },
});
