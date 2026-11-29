import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, space } from '@/theme';
import { CATEGORIES, CATEGORY_META, Category } from '@/types';

export function CategoryPicker({
  value,
  onChange,
  allowAll,
}: {
  value: Category | null;
  onChange: (c: Category | null) => void;
  allowAll?: boolean;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {allowAll ? <Tab label="All" active={value === null} onPress={() => onChange(null)} /> : null}
      {CATEGORIES.map((c) => (
        <Tab
          key={c}
          label={`${CATEGORY_META[c].icon} ${CATEGORY_META[c].plural}`}
          active={value === c}
          onPress={() => onChange(c)}
        />
      ))}
    </ScrollView>
  );
}

function Tab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tab, active && styles.active]}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.text, active && styles.activeText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2) },
  tab: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  active: { backgroundColor: colors.brass, borderColor: colors.brass },
  text: { color: colors.paperDim, fontSize: 13 },
  activeText: { color: colors.wall, fontWeight: '700' },
});
