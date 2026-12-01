import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { categoryLabel, statusLabel, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { peekCover } from '@/lib/covers';
import { findDuplicate } from '@/lib/dedupe';
import { runEnrichment } from '@/lib/enrich';
import { displayTitle, secondaryTitle, TitlePrefs, titleKeys } from '@/lib/languages';
import { titleSimilarity } from '@/lib/text';
import { useTitlePrefs } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { space, type, useTheme } from '@/theme';
import { CATEGORIES, Category, SearchResult, ShelfItem, Status } from '@/types';
import { Artwork } from './Artwork';
import { CategoryDot, MediaRow, QuickAdd } from './Media';
import { Chip, ChipRow } from './ui';

interface Props {
  query: string;
  results: SearchResult[];
  loading: boolean;
  interpretedAs?: string;
  failures: number;
  onAdded: (message: string) => void;
}

const PER_GROUP_PREVIEW = 3;

function haptic() {
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function SearchResults({ query, results, loading, interpretedAs, failures, onAdded }: Props) {
  const p = useTheme();
  const [filter, setFilter] = useState<Category | null>(null);
  const items = useShelf((s) => s.items);
  const lang = useTitlePrefs();
  const all = useMemo(() => Object.values(items), [items]);
  const localMatches = useMemo(() => matchLibrary(all, [query, interpretedAs]), [all, query, interpretedAs]);

  const counts = useMemo(() => {
    const c: Partial<Record<Category, number>> = {};
    for (const r of results) c[r.category] = (c[r.category] ?? 0) + 1;
    return c;
  }, [results]);
  const groups = (filter ? [filter] : CATEGORIES).filter((c) => counts[c]);

  const select = (r: SearchResult, status: Status) => {
    const existing = findDuplicate(all, { ...r, sourceKey: r.key });
    const store = useShelf.getState();
    // For an item already in the library this also fills in a missing cover or details.
    store.addFromResult({ ...r, coverUrl: r.coverUrl ?? peekCover(r) }, status);
    if (existing) store.setStatus(existing.id, status);
    haptic();
    track('item_added', { category: r.category, status, source: r.provider });
    onAdded(t('home.added', { title: displayTitle(r, lang), status: statusLabel(status, r.category) }));
    runEnrichment(); // fetch title variants for the new item in the background
  };

  return (
    <View style={{ paddingBottom: space(8) }}>
      {/* Fixed category tabs: All, Movies, Series, Books, Comics, Games, Music, Anime */}
      <ChipRow>
        <Chip label={t('common.all')} active={!filter} onPress={() => setFilter(null)} count={results.length || undefined} />
        {CATEGORIES.map((c) => (
          <Chip key={c} label={categoryLabel(c, true)} active={filter === c} onPress={() => setFilter(filter === c ? null : c)} count={counts[c]} />
        ))}
      </ChipRow>

      {interpretedAs ? (
        <Text style={{ ...type.caption, color: p.textMuted, paddingHorizontal: space(4), marginTop: space(3) }}>
          {t('search.showingFor')} <Text style={{ color: p.accent, fontWeight: '700' }}>{interpretedAs}</Text>
        </Text>
      ) : null}

      {localMatches.length ? (
        <View style={{ marginTop: space(4) }}>
          <Text style={{ ...type.overline, color: p.success, paddingHorizontal: space(4) }}>{t('search.onShelf')}</Text>
          {localMatches.map((i) => (
            <MediaRow key={i.id} item={i} />
          ))}
        </View>
      ) : null}

      {loading && !results.length ? <ActivityIndicator color={p.accent} style={{ marginTop: space(10) }} /> : null}

      {!loading && !results.length && !localMatches.length ? (
        <Text style={{ ...type.body, color: p.textMuted, textAlign: 'center', marginTop: space(10), paddingHorizontal: space(8) }}>
          {failures ? t('search.offline') : t('search.nothing')}
        </Text>
      ) : null}

      {groups.map((c) => (
        <ResultGroup
          key={c}
          category={c}
          results={results.filter((r) => r.category === c)}
          expanded={!!filter}
          library={all}
          lang={lang}
          onSelect={select}
        />
      ))}

      {results.length && failures ? (
        <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center', marginTop: space(4) }}>{t('search.partial')}</Text>
      ) : null}
    </View>
  );
}

function ResultGroup({
  category,
  results,
  expanded,
  library,
  lang,
  onSelect,
}: {
  category: Category;
  results: SearchResult[];
  expanded: boolean;
  library: ShelfItem[];
  lang: TitlePrefs;
  onSelect: (r: SearchResult, s: Status) => void;
}) {
  const p = useTheme();
  const [more, setMore] = useState(false);
  const shown = expanded || more ? results : results.slice(0, PER_GROUP_PREVIEW);
  return (
    <View style={{ marginTop: space(5) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), paddingHorizontal: space(4), marginBottom: space(1) }}>
        <CategoryDot category={category} />
        <Text style={{ ...type.overline, color: p.textMuted, flex: 1 }}>{categoryLabel(category, true)}</Text>
        {!expanded && results.length > PER_GROUP_PREVIEW ? (
          <Text onPress={() => setMore((m) => !m)} style={{ ...type.label, color: p.accent }}>
            {more ? '−' : `+${results.length - PER_GROUP_PREVIEW}`}
          </Text>
        ) : null}
      </View>
      {shown.map((r) => {
        const existing = findDuplicate(library, { ...r, sourceKey: r.key });
        const title = displayTitle(r, lang);
        const other = secondaryTitle(r, lang);
        return (
          <View key={r.key} style={{ flexDirection: 'row', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(2.5) }}>
            <Artwork category={r.category} title={title} uri={r.coverUrl} year={r.year} creator={r.creator} width={56} aspect={2 / 3} rounded={8} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={2} style={{ ...type.body, fontWeight: '700', color: p.text }}>
                {title}
              </Text>
              <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted }}>
                {[r.year, r.creator, other].filter(Boolean).join(' · ')}
              </Text>
              <View style={{ marginTop: space(2) }}>
                <QuickAdd category={r.category} current={existing?.status} onSelect={(s) => onSelect(r, s)} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function matchLibrary(items: ShelfItem[], queries: (string | undefined)[]): ShelfItem[] {
  const qs = queries.filter((q): q is string => !!q && q.trim().length >= 2);
  return items
    .map((i) => {
      const keys = [...titleKeys(i)];
      return { i, s: Math.max(0, ...qs.flatMap((q) => keys.map((k) => titleSimilarity(q, k)))) };
    })
    .filter((x) => x.s >= 0.85)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map((x) => x.i);
}
