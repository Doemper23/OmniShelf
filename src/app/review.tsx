import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Artwork } from '@/components/Artwork';
import { Button, EmptyState, Input, Muted } from '@/components/ui';
import { categoryLabel, t } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { needsReview } from '@/lib/review';
import { searchEverything } from '@/lib/search';
import { searchOpenLibrary } from '@/lib/search/providers/books';
import { useTitlePrefs } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { hairline, radius, space, type, useTheme } from '@/theme';
import type { SearchResult, ShelfItem } from '@/types';

/** Items the automatic lookup could not identify, to be confirmed by hand. */
export default function ReviewScreen() {
  const p = useTheme();
  const items = useShelf((s) => s.items);
  const queue = useMemo(() => Object.values(items).filter(needsReview).sort((a, b) => a.title.localeCompare(b.title)), [items]);
  return (
    <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12), gap: space(4) }} keyboardShouldPersistTaps="handled">
      {queue.length ? (
        <>
          <Muted>{t('review.intro')}</Muted>
          <Text style={{ ...type.overline, color: p.textMuted }}>{t('review.count', { count: queue.length })}</Text>
          {queue.slice(0, 20).map((i) => (
            <ReviewCard key={i.id} item={i} />
          ))}
        </>
      ) : (
        <EmptyState icon="checkmark-done-outline" title={t('review.empty')} />
      )}
    </ScrollView>
  );
}

const ISBN = /^[0-9][0-9\- ]{8,15}[0-9Xx]$/;

function ReviewCard({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const lang = useTitlePrefs();
  const [query, setQuery] = useState([item.title, item.creator].filter(Boolean).join(' '));
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const store = useShelf.getState();

  useEffect(() => {
    const ctrl = new AbortController();
    const q = query.trim();
    const timer = setTimeout(async () => {
      try {
        const isbn = q.replace(/[\s-]/g, '');
        const found = ISBN.test(q) ? await searchOpenLibrary(`isbn:${isbn}`, ctrl.signal) : (await searchEverything(q, { signal: ctrl.signal })).results;
        if (!ctrl.signal.aborted) setResults(found.filter((r) => r.category === item.category).slice(0, 5));
      } catch {
        if (!ctrl.signal.aborted) setResults([]);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, item.category]);

  return (
    <View style={{ gap: space(3), padding: space(3.5), borderRadius: radius.lg, borderWidth: hairline * 2, borderColor: p.border, backgroundColor: p.surface }}>
      <View style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
        <Artwork category={item.category} title={displayTitle(item, lang)} uri={item.coverUrl} width={44} aspect={2 / 3} rounded={radius.sm} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ ...type.label, color: p.text }}>
            {displayTitle(item, lang)}
          </Text>
          <Text style={{ ...type.caption, color: p.textMuted }}>{[categoryLabel(item.category), item.creator, item.year].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      <Input value={query} onChangeText={setQuery} placeholder={t('review.searchPlaceholder')} autoCapitalize="none" autoCorrect={false} icon="search" />
      {results === null ? <Muted style={{ fontSize: 13 }}>{t('review.searching')}</Muted> : null}
      {results && !results.length ? <Muted style={{ fontSize: 13 }}>{t('review.noResults')}</Muted> : null}
      {results?.map((r) => (
        <View key={r.key} style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
          <Artwork category={r.category} title={r.title} uri={r.coverUrl} width={40} aspect={2 / 3} rounded={6} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={{ ...type.label, color: p.text }}>
              {r.title}
            </Text>
            <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted }}>
              {[r.creator, r.year].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Button label={t('review.thisOne')} small onPress={() => store.applyMatch(item.id, { ...r, titles: { ...(r.titles ?? {}), ...(item.titles ?? {}) } })} />
        </View>
      ))}
      <Button label={t('review.skip')} small variant="secondary" onPress={() => store.dismissReview(item.id)} />
    </View>
  );
}

