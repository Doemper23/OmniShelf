import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plank } from '@/components/Plank';
import { SearchResults } from '@/components/SearchResults';
import { ShelfRow } from '@/components/ShelfRow';
import { useSearch } from '@/lib/search/useSearch';
import { selectList, useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORIES } from '@/types';

export default function ShelfScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const search = useSearch(query);
  const items = useShelf((s) => s.items);
  const watchlist = useMemo(() => selectList(items, 'want'), [items]);
  const searching = query.trim().length >= 2;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <LinearGradient colors={[colors.wallLight, colors.wall]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + space(4), paddingBottom: space(10) }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>OmniShelf</Text>
        <Text style={styles.tagline}>One shelf for everything you want to watch, read & hear.</Text>

        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Put something on the shelf…"
              placeholderTextColor={colors.muted}
              style={styles.input}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Search movies, series, books, comics, albums and anime"
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={10}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
          <Plank />
        </View>

        {toast ? <Text style={styles.toast}>✓ “{toast}” is on your shelf</Text> : null}

        {searching ? (
          <SearchResults
            {...search}
            query={query}
            onAdded={(title) => {
              setToast(title);
              setQuery('');
              Keyboard.dismiss();
            }}
          />
        ) : watchlist.length ? (
          CATEGORIES.map((c) => {
            const list = watchlist.filter((i) => i.category === c);
            return list.length ? <ShelfRow key={c} category={c} items={list} /> : null;
          })
        ) : (
          <EmptyShelf />
        )}
      </ScrollView>
    </LinearGradient>
  );
}

function EmptyShelf() {
  return (
    <View style={{ marginTop: space(6) }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ marginBottom: space(6) }}>
          <View style={styles.ghostRow}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.ghost, { height: 96 + ((i * 17 + row * 11) % 30) }]} />
            ))}
          </View>
          <Plank />
        </View>
      ))}
      <Text style={styles.emptyText}>
        Your shelf is empty.{'\n'}Type a title above — a film, series, book, comic, album or anime.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    color: colors.brass,
    fontFamily: fonts.serif,
    fontSize: 34,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 1,
  },
  tagline: { color: colors.paperDim, textAlign: 'center', marginTop: space(1), marginBottom: space(6), paddingHorizontal: space(6) },
  searchWrap: { marginHorizontal: space(4), marginBottom: space(5) },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    backgroundColor: colors.paper,
    borderRadius: 8,
    paddingHorizontal: space(3),
    marginHorizontal: space(3),
    marginBottom: -2,
    borderWidth: 2,
    borderColor: colors.brass,
  },
  input: {
    flex: 1,
    paddingVertical: space(3),
    fontSize: 16,
    color: colors.wall,
    fontFamily: fonts.serif,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  toast: { color: colors.success, textAlign: 'center', marginBottom: space(3), fontWeight: '600' },
  ghostRow: { flexDirection: 'row', gap: space(3), paddingHorizontal: space(5), alignItems: 'flex-end' },
  ghost: {
    width: 64,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.cardBorder,
    borderRadius: 3,
  },
  emptyText: { color: colors.paperDim, textAlign: 'center', lineHeight: 22, paddingHorizontal: space(8) },
});
