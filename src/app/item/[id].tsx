import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { CoverPanel } from '@/components/CoverPanel';
import { DetailTabBar } from '@/components/DetailTabBar';
import { Artwork } from '@/components/Artwork';
import { CategoryDot } from '@/components/Media';
import { Button, Chip, Icon, Input, ProgressBar, Segmented, Stars } from '@/components/ui';
import { airingLabel, categoryLabel, formatDate, statusLabel, t, TKey } from '@/i18n';
import { track } from '@/lib/analytics';
import { confirmAction } from '@/lib/confirm';
import { fetchDetails, formatDuration } from '@/lib/details';
import { epKey, epLabel, episodesUpTo, hasAired, nextEpisode, seasonsOf } from '@/lib/episodeLogic';
import { ensureEpisodes } from '@/lib/episodes';
import { displayTitle, TITLE_LANGUAGES } from '@/lib/languages';
import { limitFor } from '@/lib/monetization';
import { formatOf, formatsFor } from '@/lib/physical';
import { useTitlePrefs } from '@/store/settings';
import { allTags, topListId, TOP_LIST_SIZE, useShelf } from '@/store/shelf';
import { hairline, radius, space, type, useTheme, webOnly } from '@/theme';
import { MediaDetails, ShelfItem, Status, statusesFor } from '@/types';

export default function ItemScreen() {
  const p = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useShelf((s) => s.items[id]);
  const lang = useTitlePrefs();
  const [note, setNoteDraft] = useState(item?.note ?? '');
  const store = useShelf.getState();

  // Fetch rich metadata once per item (synopsis, runtime, tracklist, …).
  useEffect(() => {
    if (!item || item.detailsFetchedAt) return;
    const ctrl = new AbortController();
    fetchDetails(item, ctrl.signal)
      .then((d) => useShelf.getState().setDetails(item.id, d ?? {}))
      // Mark as fetched even on failure so we do not spin forever; retried on next import/enrich.
      .catch(() => !ctrl.signal.aborted && useShelf.getState().setDetails(item.id, {}));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  // Series: make sure the episode list is loaded (and refreshed for running shows).
  useEffect(() => {
    if (item?.category === 'tv') void ensureEpisodes(item.id);
  }, [item?.id, item?.category]);

  if (!item) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: p.textMuted }}>{t('item.gone')}</Text>
      </View>
    );
  }

  const loadingDetails = !item.detailsFetchedAt;
  const title = displayTitle(item, lang);
  const variants = TITLE_LANGUAGES.filter((l) => item.titles?.[l.code] && item.titles[l.code] !== title);

  const changeStatus = (s: Status) => {
    store.setStatus(item.id, s);
    track('status_changed', { category: item.category, status: s });
  };

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingBottom: space(24) }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: '' }} />

      {/* Hero: blurred artwork backdrop + cover */}
      <View style={{ height: 260, justifyContent: 'flex-end', alignItems: 'center', overflow: 'hidden' }}>
        {item.coverUrl ? (
          <Image source={{ uri: item.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
        ) : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: p.bg, opacity: item.coverUrl ? (p.scheme === 'light' ? 0.35 : 0.55) : 1 }]} />
        <LinearGradient colors={[p.bg + '00', p.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
        <View style={{ marginBottom: space(4), shadowColor: '#000', shadowOpacity: p.scheme === 'light' ? 0.18 : 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 10 }}>
          <Artwork category={item.category} title={title} uri={item.coverUrl} year={item.year} creator={item.creator} width={item.category === 'album' ? 180 : 150} />
        </View>
      </View>

      <View style={{ paddingHorizontal: space(5), gap: space(1) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <CategoryDot category={item.category} />
          <Text style={{ ...type.overline, color: p.textMuted }}>{[categoryLabel(item.category), item.year].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text style={{ ...type.title, fontSize: 26, color: p.text }}>{title}</Text>
        {variants.length || item.titleLang ? (
          // Other known titles; tapping one shows the item under that title from now on.
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), marginTop: space(1) }}>
            {item.titleLang ? (
              <Pressable
                onPress={() => store.setTitleLang(item.id, undefined)}
                accessibilityRole="button"
                style={({ pressed }) => ({ paddingHorizontal: space(2.5), paddingVertical: space(1), borderRadius: radius.pill, backgroundColor: p.surfaceAlt, opacity: pressed ? 0.6 : 1 })}
              >
                <Text style={{ ...type.label, color: p.text }}>{t('item.titleAuto')}</Text>
              </Pressable>
            ) : null}
            {variants.map((l) => (
              <Pressable
                key={l.code}
                onPress={() => store.setTitleLang(item.id, l.code)}
                accessibilityRole="button"
                accessibilityLabel={`${l.name}: ${item.titles![l.code]}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(2.5), paddingVertical: space(1), borderRadius: radius.pill, borderWidth: hairline * 2, borderColor: p.border, opacity: pressed ? 0.6 : 1 })}
              >
                <Text style={{ ...type.caption, color: p.textFaint }}>{l.code.toUpperCase()}</Text>
                <Text style={{ ...type.label, color: p.textMuted }}>{item.titles![l.code]}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {item.creator ? <Text style={{ ...type.body, color: p.textMuted }}>{item.creator}</Text> : null}
      </View>

      <Block title={t('item.status')}>
        <Segmented<Status>
          value={item.status}
          onChange={changeStatus}
          colors={p.status}
          // An imported item may hold a status its category no longer offers: keep it visible.
          options={Array.from(new Set([...statusesFor(item.category), item.status])).map((s) => ({ value: s, label: statusLabel(s, item.category) }))}
        />
        <Text style={{ ...type.caption, color: p.textFaint }}>
          {[
            t('item.added', { date: formatDate(item.addedAt) }),
            item.startedAt ? t('item.started', { date: formatDate(item.startedAt) }) : null,
            item.finishedAt ? t('item.finished', { date: formatDate(item.finishedAt) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Block>

      {item.category === 'tv' ? <EpisodesBlock item={item} /> : null}

      <Block title={t('cover.title')}>
        <CoverPanel item={item} />
      </Block>
      {item.category !== 'tv' && item.progress && (item.status === 'in_progress' || item.status === 'dropped') ? <ProgressEditor item={item} /> : null}

      <Block title={t('item.rating')}>
        <Stars value={item.rating} onChange={(v) => store.setRating(item.id, v)} />
      </Block>

      <PhysicalEditor item={item} />
      <TagsEditor item={item} />
      <ListsEditor item={item} />

      <Details details={item.details} loading={loadingDetails} />

      <Block title={t('item.note')}>
        <TextInput
          value={note}
          onChangeText={setNoteDraft}
          onBlur={() => note !== (item.note ?? '') && store.setNote(item.id, note)}
          placeholder={t('item.notePlaceholder')}
          placeholderTextColor={p.textFaint}
          multiline
          style={[
            { minHeight: 90, backgroundColor: p.surfaceAlt, borderRadius: radius.md, padding: space(3.5), color: p.text, ...type.body, textAlignVertical: 'top' },
            webOnly({ outlineStyle: 'none' } as object),
          ]}
        />
      </Block>

      <View style={{ paddingHorizontal: space(5), marginTop: space(8) }}>
        <Button
          label={t('item.removeFromLibrary')}
          variant="danger"
          icon="trash-outline"
          onPress={() =>
            confirmAction(
              t('item.removeConfirm', { title }),
              () => {
                store.remove(item.id);
                router.back();
              },
              t('common.remove'),
            )
          }
        />
      </View>
    </ScrollView>
    <DetailTabBar />
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  const p = useTheme();
  return (
    <View style={{ paddingHorizontal: space(5), marginTop: space(6), gap: space(2.5) }}>
      <Text style={{ ...type.overline, color: p.textMuted }}>{title}</Text>
      {children}
    </View>
  );
}

/** Episode checklist like a TV tracker: tick what you watched, see where you are, jump seasons. */
function EpisodesBlock({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const seasons = useMemo(() => seasonsOf(item.episodes ?? []), [item.episodes]);
  const next = nextEpisode(item);
  const seen = useMemo(() => new Set(item.seenEpisodes), [item.seenEpisodes]);
  const [picked, setPicked] = useState<number>();
  if (!item.episodes?.length) {
    return (
      <Block title={t('item.episodes')}>
        <Text style={{ ...type.caption, color: p.textFaint }}>{item.episodesFetchedAt ? t('item.noEpisodes') : t('item.loadingEpisodes')}</Text>
      </Block>
    );
  }
  const season = seasons.find((s) => s.season === (picked ?? next?.season)) ?? seasons[seasons.length - 1];
  const store = useShelf.getState();
  const aired = season.episodes.filter((e) => hasAired(e));
  const allSeen = aired.length > 0 && aired.every((e) => seen.has(epKey(e)));
  const pr = item.progress;
  return (
    <Block title={t('item.episodes')}>
      <View style={{ gap: 4 }}>
        <Text style={{ ...type.heading, color: p.text }}>{next ? t('item.nextEpisode', { ep: epLabel(next) }) : t('item.upToDate')}</Text>
        {next?.name ? <Text style={{ ...type.body, color: p.textMuted }}>{next.name}</Text> : null}
        {pr?.total ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('unit.episode', { count: pr.current })} {t('item.progressOf', { total: pr.total })}</Text> : null}
        {pr?.total ? <ProgressBar value={pr.current / pr.total} /> : null}
      </View>
      {seasons.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {seasons.map((s) => (
            <Chip key={s.season} label={t('item.season', { n: s.season })} active={s.season === season.season} onPress={() => setPicked(s.season)} />
          ))}
        </ScrollView>
      ) : null}
      <View>
        {season.episodes.map((e) => {
          const done = seen.has(epKey(e));
          const ok = hasAired(e);
          return (
            <Pressable
              key={epKey(e)}
              disabled={!ok}
              onPress={() => store.markEpisodes(item.id, [epKey(e)], !done)}
              onLongPress={() => store.markEpisodes(item.id, episodesUpTo(item.episodes!, e).filter((x) => hasAired(x)).map(epKey), true)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done, disabled: !ok }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(2.5), opacity: !ok ? 0.45 : pressed ? 0.6 : 1, borderBottomWidth: hairline, borderBottomColor: p.border })}
            >
              <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={done ? p.success : p.textFaint} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ ...type.label, color: p.text }}>
                  {e.number}. {e.name ?? epLabel(e)}
                </Text>
                {e.air ? <Text style={{ ...type.caption, color: p.textFaint }}>{ok ? formatDate(Date.parse(e.air)) : t('item.airs', { date: formatDate(Date.parse(e.air)) })}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button
        label={allSeen ? t('item.clearSeason') : t('item.markSeason')}
        small
        variant="secondary"
        onPress={() => store.markEpisodes(item.id, aired.map(epKey), !allSeen)}
      />
      <Text style={{ ...type.caption, color: p.textFaint }}>{t('item.episodesHint')}</Text>
    </Block>
  );
}

function ProgressEditor({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const pr = item.progress!;
  const setProgress = useShelf((s) => s.setProgress);
  const [totalDraft, setTotalDraft] = useState(pr.total ? String(pr.total) : '');
  const step = pr.unit === 'percent' ? 5 : 1;
  return (
    <Block title={t('item.progress')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <StepBtn icon="remove" onPress={() => setProgress(item.id, pr.current - step)} />
        <Text style={{ ...type.title, color: p.text, minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
          {pr.unit === 'percent' ? `${pr.current}%` : pr.current}
        </Text>
        <StepBtn icon="add" onPress={() => setProgress(item.id, pr.current + step)} />
        {pr.unit !== 'percent' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5), flex: 1 }}>
            <Text style={{ ...type.body, color: p.textMuted }}>/</Text>
            <TextInput
              value={totalDraft}
              onChangeText={setTotalDraft}
              onBlur={() => setProgress(item.id, pr.current, parseInt(totalDraft, 10) || undefined)}
              keyboardType="number-pad"
              placeholder="?"
              placeholderTextColor={p.textFaint}
              style={[{ ...type.heading, color: p.text, minWidth: 48, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: p.border }, webOnly({ outlineStyle: 'none' } as object)]}
            />
            <Text style={{ ...type.caption, color: p.textMuted }}>{t(`unit.${pr.unit}` as TKey, { count: pr.total ?? 2 }).replace(/^\S+\s/, '')}</Text>
          </View>
        ) : null}
      </View>
      {pr.total ? <ProgressBar value={pr.current / pr.total} height={6} /> : null}
    </Block>
  );
}

function StepBtn({ icon, onPress }: { icon: 'add' | 'remove'; onPress: () => void }) {
  const p = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityLabel={icon === 'add' ? t('a11y.increase') : t('a11y.decrease')} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: p.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

function PhysicalEditor({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const setOwned = useShelf((s) => s.setOwned);
  const current = formatOf(item);
  return (
    <Block title={t('item.physical')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <Icon name="cube-outline" size={20} color={item.owned ? p.accent : p.textMuted} />
        <Text style={{ ...type.body, color: p.text, flex: 1 }}>{t('item.ownIt')}</Text>
        <Switch value={!!item.owned} onValueChange={(v) => setOwned(item.id, v)} trackColor={{ true: p.accent, false: p.border }} />
      </View>
      {item.owned ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {formatsFor(item.category).map((f) => (
            <Chip key={f} label={t(`format.${f}` as TKey)} active={current === f} onPress={() => setOwned(item.id, true, f)} />
          ))}
          <Chip icon="library-outline" label={t('tabs.shelf')} onPress={() => router.push('/shelf')} />
        </View>
      ) : null}
    </Block>
  );
}

function TagsEditor({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const items = useShelf((s) => s.items);
  const setTags = useShelf((s) => s.setTags);
  const [draft, setDraft] = useState('');
  const existing = useMemo(() => allTags(items).map((x) => x.tag), [items]);
  const tags = item.tags ?? [];
  const suggestions = existing.filter((x) => !tags.includes(x) && (!draft || x.startsWith(draft.toLowerCase()))).slice(0, 6);
  const atLimit = existing.length >= limitFor('tags');
  const add = (tag: string) => {
    const clean = tag.trim().toLowerCase().replace(/^#/, '');
    if (!clean || (atLimit && !existing.includes(clean))) return;
    setTags(item.id, [...tags, clean]);
    setDraft('');
  };
  return (
    <Block title={t('item.tags')}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {tags.map((tg) => (
          <Chip key={tg} label={`#${tg} ×`} active onPress={() => setTags(item.id, tags.filter((x) => x !== tg))} />
        ))}
      </View>
      <Input value={draft} onChangeText={setDraft} placeholder={t('item.addTag')} autoCapitalize="none" onSubmitEditing={() => add(draft)} returnKeyType="done" icon="pricetag-outline" />
      {suggestions.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {suggestions.map((s) => (
            <Chip key={s} label={`#${s}`} onPress={() => add(s)} />
          ))}
        </View>
      ) : null}
      {atLimit ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('pro.title')}</Text> : null}
    </Block>
  );
}

function ListsEditor({ item }: { item: ShelfItem }) {
  const collections = useShelf((s) => s.collections);
  const { toggleInList, addToTop, removeFromList } = useShelf.getState();
  const custom = Object.values(collections).filter((c) => c.kind === 'list');
  const top = collections[topListId(item.category)];
  const inTop = !!top?.itemIds.includes(item.id);
  const topFull = (top?.itemIds.length ?? 0) >= TOP_LIST_SIZE;
  return (
    <Block title={t('item.lists')}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        <Chip
          icon="trophy-outline"
          label={inTop ? `Top 10 · #${top!.itemIds.indexOf(item.id) + 1}` : 'Top 10'}
          active={inTop}
          onPress={() => (inTop ? removeFromList(top!.id, item.id) : !topFull && addToTop(item.id))}
        />
        {custom.map((c) => (
          <Chip key={c.id} label={c.name} active={c.itemIds.includes(item.id)} onPress={() => toggleInList(c.id, item.id)} />
        ))}
        <Chip icon="add" label={t('lists.newList')} onPress={() => router.push('/lists')} />
      </View>
    </Block>
  );
}

function Details({ details, loading }: { details?: MediaDetails; loading: boolean }) {
  const p = useTheme();
  const [expanded, setExpanded] = useState(false);
  const d = details ?? {};
  const facts: [string, string | undefined][] = [
    [t('item.details.genres'), d.genres?.slice(0, 4).join(', ')],
    [t('item.details.runtime'), d.runtimeMinutes ? t('item.details.runtimeValue', { count: d.runtimeMinutes }) : undefined],
    [t('item.details.seasons'), d.seasons?.toString()],
    [t('item.details.episodes'), d.episodes?.toString()],
    [t('item.details.airing'), airingLabel(d.airingStatus)],
    [t('item.details.pages'), d.pages?.toString()],
    [t('item.details.chapters'), d.chapters?.toString()],
    [t('item.details.volumes'), d.volumes?.toString()],
    [t('item.details.issue'), d.issueNumber],
    [t('item.details.writers'), d.writers?.join(', ')],
    [t('item.details.artists'), d.artists?.join(', ')],
    [t('item.details.publisher'), d.publisher],
    [t('item.details.isbn'), d.isbn],
    [t('item.details.platforms'), d.platforms?.join(', ')],
    [t('item.details.developer'), d.developer],
  ];
  const shown = facts.filter((f): f is [string, string] => !!f[1]);
  if (!loading && !d.synopsis && !shown.length && !d.tracklist?.length) return null;
  return (
    <Block title={t('item.about')}>
      {loading && !d.synopsis ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('item.loadingDetails')}</Text> : null}
      {d.synopsis ? (
        <Text onPress={() => setExpanded((e) => !e)} numberOfLines={expanded ? undefined : 5} style={{ ...type.body, color: p.text, lineHeight: 22 }}>
          {d.synopsis}
        </Text>
      ) : null}
      {shown.length ? (
        <View style={{ backgroundColor: p.surface, borderRadius: radius.md, borderWidth: 1, borderColor: p.border, paddingHorizontal: space(3.5) }}>
          {shown.map(([k, v], i) => (
            <View key={k} style={{ flexDirection: 'row', paddingVertical: space(2.5), borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: p.border, gap: space(3) }}>
              <Text style={{ ...type.label, color: p.textMuted, width: 96 }}>{k}</Text>
              <Text style={{ ...type.body, color: p.text, flex: 1 }}>{v}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {d.tracklist?.length ? (
        <View style={{ gap: 2 }}>
          <Text style={{ ...type.label, color: p.textMuted, marginTop: space(2) }}>{t('item.details.tracklist')}</Text>
          {d.tracklist.map((tr, i) => (
            <View key={`${i}-${tr.title}`} style={{ flexDirection: 'row', gap: space(3), paddingVertical: 4 }}>
              <Text style={{ ...type.caption, color: p.textFaint, width: 20, textAlign: 'right' }}>{i + 1}</Text>
              <Text style={{ ...type.body, color: p.text, flex: 1 }} numberOfLines={1}>
                {tr.title}
              </Text>
              {tr.lengthSeconds ? <Text style={{ ...type.caption, color: p.textFaint }}>{formatDuration(tr.lengthSeconds)}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {d.url ? (
        <Text onPress={() => void WebBrowser.openBrowserAsync(d.url!)} style={{ ...type.label, color: p.accent }}>
          {t('item.details.source')} ↗
        </Text>
      ) : null}
    </Block>
  );
}
