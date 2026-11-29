import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { computeStats } from '@/lib/stats';
import { displayTitle } from '@/lib/languages';
import { useTitleLanguage } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META } from '@/types';

const BAR = colors.brass; // single series -> single hue
const CHART_H = 120;

export default function StatsScreen() {
  const items = useShelf((s) => s.items);
  const stats = useMemo(() => computeStats(Object.values(items)), [items]);
  const [month, setMonth] = useState<number | null>(null);
  const lang = useTitleLanguage();
  const maxCat = Math.max(1, ...stats.byCategory.map((c) => c.done));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.count));
  const selected = month ?? stats.monthly.length - 1;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.tiles}>
        <Tile value={String(stats.finished)} label="Finished" />
        <Tile value={String(stats.onShelf)} label="On the shelf" />
        <Tile value={String(stats.finishedThisYear)} label={`In ${new Date().getFullYear()}`} />
        <Tile value={stats.averageRating ? `${stats.averageRating.toFixed(1)}★` : '—'} label="Avg rating" />
      </View>

      <Text style={styles.h}>Finished by category</Text>
      <View style={styles.card}>
        {stats.byCategory.map(({ category, done, want }) => (
          <View key={category} style={styles.hRow}>
            <Text style={styles.hLabel}>
              {CATEGORY_META[category].icon} {CATEGORY_META[category].plural}
            </Text>
            <View style={styles.hTrack}>
              {done > 0 ? <View style={[styles.hBar, { width: `${(done / maxCat) * 100}%` }]} /> : null}
            </View>
            <Text style={styles.hValue}>{done}</Text>
            <Text style={styles.hWant}>+{want}</Text>
          </View>
        ))}
        <Text style={styles.caption}>Bar = finished · “+n” = still on the shelf</Text>
      </View>

      <Text style={styles.h}>Last 12 months</Text>
      <View style={styles.card}>
        <Text style={styles.readout}>
          <Text style={styles.readoutValue}>{stats.monthly[selected].count}</Text> finished in{' '}
          {stats.monthly[selected].label}
        </Text>
        <View style={styles.vChart}>
          <View style={styles.baseline} />
          {stats.monthly.map((m, i) => (
            <Pressable
              key={m.key}
              style={styles.vCol}
              onPress={() => setMonth(i)}
              onHoverIn={() => setMonth(i)}
              accessibilityLabel={`${m.label}: ${m.count} finished`}
            >
              <View
                style={[
                  styles.vBar,
                  { height: m.count ? Math.max(4, (m.count / maxMonth) * CHART_H) : 0, opacity: i === selected ? 1 : 0.75 },
                ]}
              />
              <Text style={[styles.vLabel, i === selected && { color: colors.paper }]}>{m.label[0]}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {stats.oldestWaiting ? (
        <>
          <Text style={styles.h}>Waiting the longest</Text>
          <View style={styles.card}>
            <Text style={styles.oldTitle}>{displayTitle(stats.oldestWaiting, lang)}</Text>
            <Text style={styles.caption}>
              On your shelf since {new Date(stats.oldestWaiting.addedAt).toLocaleDateString()}
            </Text>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: space(4), paddingBottom: space(12) },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  tile: {
    flexGrow: 1,
    minWidth: '45%',
    backgroundColor: colors.card,
    borderRadius: 8,
    padding: space(3),
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  tileValue: { color: colors.paper, fontFamily: fonts.serif, fontSize: 28, fontWeight: '700' },
  tileLabel: { color: colors.muted, fontSize: 12 },
  h: { color: colors.paperDim, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: space(6), marginBottom: space(2) },
  card: { backgroundColor: colors.card, borderRadius: 8, padding: space(3), borderWidth: 1, borderColor: colors.cardBorder, gap: space(2) },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  hLabel: { color: colors.paper, width: 96, fontSize: 13 },
  hTrack: { flex: 1, height: 10 },
  hBar: { height: 10, backgroundColor: BAR, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  hValue: { color: colors.paper, width: 24, textAlign: 'right', fontVariant: ['tabular-nums'] },
  hWant: { color: colors.muted, width: 30, fontSize: 12, fontVariant: ['tabular-nums'] },
  caption: { color: colors.muted, fontSize: 11 },
  readout: { color: colors.paperDim },
  readoutValue: { color: colors.paper, fontWeight: '700', fontSize: 18 },
  vChart: { flexDirection: 'row', alignItems: 'flex-end', height: CHART_H + 22, gap: 2 },
  baseline: { position: 'absolute', left: 0, right: 0, bottom: 20, height: 1, backgroundColor: colors.cardBorder },
  vCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  vBar: { width: '70%', backgroundColor: BAR, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  vLabel: { color: colors.muted, fontSize: 10, height: 20, lineHeight: 20 },
  oldTitle: { color: colors.paper, fontFamily: fonts.serif, fontSize: 18, fontWeight: '700' },
});
