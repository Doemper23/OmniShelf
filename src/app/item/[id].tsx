import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Cover } from '@/components/Cover';
import { Plank } from '@/components/Plank';
import { displayTitle, TITLE_LANGUAGES } from '@/lib/languages';
import { useTitleLanguage } from '@/store/settings';
import { TOP_LIST_SIZE, useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META } from '@/types';

function confirm(message: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: onYes },
  ]);
}

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useShelf((s) => s.items[id]);
  const topList = useShelf((s) => (item ? s.topLists[item.category] : undefined));
  const { setStatus, setRating, setNote, remove, addToTop, removeFromTop } = useShelf.getState();
  const [note, setNoteDraft] = useState(item?.note ?? '');
  const lang = useTitleLanguage();

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>This item is no longer on your shelf.</Text>
      </View>
    );
  }

  const meta = CATEGORY_META[item.category];
  const title = displayTitle(item, lang);
  const variants = TITLE_LANGUAGES.filter((l) => item.titles?.[l.code] && item.titles[l.code] !== title);
  const done = item.status === 'done';
  const rank = topList?.indexOf(item.id) ?? -1;
  const topFull = (topList?.length ?? 0) >= TOP_LIST_SIZE;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: meta.label }} />
      <View style={styles.hero}>
        <Cover category={item.category} title={title} coverUrl={item.coverUrl} height={220} />
      </View>
      <Plank />

      <Text style={[styles.badge, { color: meta.color }]}>
        {meta.icon} {meta.label.toUpperCase()}
      </Text>
      <Text style={styles.title}>{title}</Text>
      {variants.length ? (
        <View style={styles.variants}>
          {variants.map((l) => (
            <Text key={l.code} style={styles.alt}>
              <Text style={styles.langCode}>{l.code.toUpperCase()} </Text>
              {item.titles![l.code]}
            </Text>
          ))}
        </View>
      ) : item.altTitle && item.altTitle !== title ? (
        <Text style={styles.alt}>{item.altTitle}</Text>
      ) : null}
      <Text style={styles.muted}>{[item.year, item.creator].filter(Boolean).join(' · ')}</Text>

      <View style={styles.section}>
        <Pressable
          style={[styles.primary, done && styles.primaryDone]}
          onPress={() => setStatus(item.id, done ? 'want' : 'done')}
          accessibilityRole="button"
        >
          <Text style={[styles.primaryText, done && { color: colors.paper }]}>
            {done ? `✓ ${meta.doneVerb} — put back on shelf` : meta.doneAction}
          </Text>
        </Pressable>
        {done && item.finishedAt ? (
          <Text style={styles.muted}>
            {meta.doneVerb} on {new Date(item.finishedAt).toLocaleDateString()}
          </Text>
        ) : null}
      </View>

      {done ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your rating</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                onPress={() => setRating(item.id, item.rating === n ? undefined : n)}
                accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                hitSlop={6}
              >
                <Text style={[styles.star, (item.rating ?? 0) >= n && styles.starOn]}>★</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Top 10 {meta.plural}</Text>
        {rank >= 0 ? (
          <Pressable style={styles.secondary} onPress={() => removeFromTop(item.category, item.id)}>
            <Text style={styles.secondaryText}>#{rank + 1} in your Top 10 · Remove</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.secondary, topFull && { opacity: 0.5 }]}
            disabled={topFull}
            onPress={() => addToTop(item.id)}
          >
            <Text style={styles.secondaryText}>{topFull ? 'Your Top 10 is full' : '🏆 Add to Top 10'}</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Note</Text>
        <TextInput
          value={note}
          onChangeText={setNoteDraft}
          onBlur={() => setNote(item.id, note)}
          placeholder="Who recommended it? Where to find it?"
          placeholderTextColor={colors.muted}
          multiline
          style={styles.note}
        />
      </View>

      <Pressable
        style={styles.remove}
        onPress={() =>
          confirm(`Remove “${title}” from your shelf?`, () => {
            remove(item.id);
            router.back();
          })
        }
      >
        <Text style={styles.removeText}>Remove from shelf</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space(5), paddingBottom: space(12) },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', paddingTop: space(2) },
  badge: { fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: space(4) },
  title: { color: colors.paper, fontFamily: fonts.serif, fontSize: 26, fontWeight: '700', marginTop: space(1) },
  alt: { color: colors.paperDim, fontStyle: 'italic', marginTop: 2 },
  variants: { marginTop: space(1) },
  langCode: { color: colors.muted, fontStyle: 'normal', fontSize: 11, fontWeight: '700' },
  muted: { color: colors.muted, marginTop: space(1) },
  section: { marginTop: space(6), gap: space(2) },
  sectionTitle: { color: colors.paperDim, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  primary: { backgroundColor: colors.brass, padding: space(3.5), borderRadius: 8, alignItems: 'center' },
  primaryDone: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.success },
  primaryText: { color: colors.wall, fontWeight: '700', fontSize: 15 },
  stars: { flexDirection: 'row', gap: space(2) },
  star: { fontSize: 32, color: colors.cardBorder },
  starOn: { color: colors.brass },
  secondary: { borderWidth: 1, borderColor: colors.cardBorder, padding: space(3), borderRadius: 8, alignItems: 'center' },
  secondaryText: { color: colors.paper },
  note: {
    minHeight: 80,
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 8,
    color: colors.paper,
    padding: space(3),
    textAlignVertical: 'top',
  },
  remove: { marginTop: space(8), alignItems: 'center', padding: space(3) },
  removeText: { color: colors.danger, fontWeight: '600' },
});
