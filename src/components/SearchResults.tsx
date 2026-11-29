import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORIES, CATEGORY_META, Category, SearchResult } from '@/types';
import { Cover } from './Cover';

interface Props {
  results: SearchResult[];
  loading: boolean;
  interpretedAs?: string;
  failures: number;
  onAdded: (title: string) => void;
}

function haptic() {
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function SearchResults({ results, loading, interpretedAs, failures, onAdded }: Props) {
  const [filter, setFilter] = useState<Category | null>(null);
  const addFromResult = useShelf((s) => s.addFromResult);
  const items = useShelf((s) => s.items);
  const onShelf = useMemo(() => new Set(Object.values(items).map((i) => i.sourceKey)), [items]);

  const present = useMemo(() => CATEGORIES.filter((c) => results.some((r) => r.category === c)), [results]);
  const visible = filter ? results.filter((r) => r.category === filter) : results;

  const add = (r: SearchResult, status: 'want' | 'done') => {
    addFromResult(r, status);
    haptic();
    onAdded(r.title);
  };

  return (
    <View style={styles.panel}>
      {interpretedAs ? (
        <Text style={styles.hint}>
          Showing results for <Text style={styles.hintStrong}>{interpretedAs}</Text>
        </Text>
      ) : null}

      {present.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All" active={!filter} onPress={() => setFilter(null)} />
          {present.map((c) => (
            <Chip
              key={c}
              label={`${CATEGORY_META[c].icon} ${CATEGORY_META[c].plural}`}
              active={filter === c}
              onPress={() => setFilter(filter === c ? null : c)}
            />
          ))}
        </ScrollView>
      ) : null}

      {loading && !results.length ? (
        <ActivityIndicator color={colors.brass} style={{ marginVertical: space(6) }} />
      ) : null}

      {!loading && !results.length ? (
        <Text style={styles.empty}>
          {failures ? "Couldn't reach the catalogues. Check your connection." : 'Nothing found. Try another spelling.'}
        </Text>
      ) : null}

      {visible.map((r) => {
        const meta = CATEGORY_META[r.category];
        const added = onShelf.has(r.key);
        return (
          <View key={r.key} style={styles.result}>
            <Cover category={r.category} title={r.title} coverUrl={r.coverUrl} height={78} />
            <View style={styles.info}>
              <Text style={[styles.badge, { color: meta.color }]}>
                {meta.icon} {meta.label.toUpperCase()}
              </Text>
              <Text style={styles.title} numberOfLines={2}>
                {r.title}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {[r.year, r.creator, r.altTitle].filter(Boolean).join(' · ')}
              </Text>
              {added ? (
                <Text style={styles.added}>✓ On your shelf</Text>
              ) : (
                <View style={styles.actions}>
                  <Pressable style={styles.primary} onPress={() => add(r, 'want')} accessibilityRole="button">
                    <Text style={styles.primaryText}>Put on shelf</Text>
                  </Pressable>
                  <Pressable style={styles.secondary} onPress={() => add(r, 'done')} accessibilityRole="button">
                    <Text style={styles.secondaryText}>{`Already ${meta.doneVerb.toLowerCase()}`}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]} accessibilityRole="button">
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: space(4),
    padding: space(3),
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: space(3),
  },
  hint: { color: colors.paperDim, fontSize: 13 },
  hintStrong: { color: colors.brass, fontWeight: '700' },
  chips: { gap: space(2) },
  chip: {
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  chipActive: { backgroundColor: colors.brass, borderColor: colors.brass },
  chipText: { color: colors.paperDim, fontSize: 13 },
  chipTextActive: { color: colors.wall, fontWeight: '700' },
  empty: { color: colors.paperDim, textAlign: 'center', marginVertical: space(4) },
  result: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  info: { flex: 1, gap: 2 },
  badge: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { color: colors.paper, fontFamily: fonts.serif, fontSize: 16, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: space(2), marginTop: space(1.5), flexWrap: 'wrap' },
  primary: { backgroundColor: colors.brass, paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: 6 },
  primaryText: { color: colors.wall, fontWeight: '700', fontSize: 13 },
  secondary: {
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  secondaryText: { color: colors.paperDim, fontSize: 13 },
  added: { color: colors.success, fontSize: 13, marginTop: space(1.5), fontWeight: '600' },
});
