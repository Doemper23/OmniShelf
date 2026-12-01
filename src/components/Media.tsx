import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { categoryLabel, statusLabel, t } from '@/i18n';
import { displayTitle, secondaryTitle } from '@/lib/languages';
import { useTitlePrefs } from '@/store/settings';
import { hairline, radius, space, type, useTheme } from '@/theme';
import { CATEGORY_META, Category, ShelfItem, Status, statusesFor } from '@/types';
import { Artwork } from './Artwork';
import { ProgressBar } from './ui';

export const openItem = (id: string) => router.push({ pathname: '/item/[id]', params: { id } });

export function progressRatio(item: ShelfItem): number | undefined {
  const pr = item.progress;
  return pr?.total ? pr.current / pr.total : undefined;
}

export function CategoryDot({ category, size = 6 }: { category: Category; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: CATEGORY_META[category].color }} />;
}

/** Status as a dot + word: no filled badge. */
export function StatusPill({ status, category }: { status: Status; category?: Category }) {
  const p = useTheme();
  const c = p.status[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
      <Text style={{ ...type.caption, color: p.textMuted }}>{statusLabel(status, category)}</Text>
    </View>
  );
}

/** Grid card: the artwork carries it; text is quiet underneath. */
export function MediaCard({ item, width, showStatus }: { item: ShelfItem; width: number; showStatus?: boolean }) {
  const p = useTheme();
  const lang = useTitlePrefs();
  const title = displayTitle(item, lang);
  const ratio = item.status === 'in_progress' ? progressRatio(item) : undefined;
  return (
    <Pressable
      onPress={() => openItem(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${categoryLabel(item.category)}, ${statusLabel(item.status, item.category)}`}
      style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Artwork category={item.category} title={title} uri={item.coverUrl} year={item.year} creator={item.creator} width={width} aspect={2 / 3} rounded={radius.md} />
      {ratio != null ? (
        <View style={{ marginTop: space(2) }}>
          <ProgressBar value={ratio} height={3} />
        </View>
      ) : null}
      <Text numberOfLines={1} style={{ ...type.label, color: p.text, marginTop: space(2.5) }}>
        {title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
        {showStatus ? (
          <StatusPill status={item.status} category={item.category} />
        ) : (
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted, flexShrink: 1 }}>
            {[categoryLabel(item.category), item.year].filter(Boolean).join(' · ')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Compact list row with a hairline divider. */
export function MediaRow({ item, prefix, right, onPress }: { item: ShelfItem; prefix?: ReactNode; right?: ReactNode; onPress?: () => void }) {
  const p = useTheme();
  const lang = useTitlePrefs();
  const title = displayTitle(item, lang);
  const other = secondaryTitle(item, lang);
  const ratio = item.status === 'in_progress' ? progressRatio(item) : undefined;
  return (
    <Pressable
      onPress={onPress ?? (() => openItem(item.id))}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3.5), paddingVertical: space(3), paddingHorizontal: space(5), backgroundColor: pressed ? p.surfaceAlt : 'transparent' })}
    >
      {prefix}
      <Artwork category={item.category} title={title} uri={item.coverUrl} year={item.year} creator={item.creator} width={46} aspect={2 / 3} rounded={radius.sm - 2} />
      <View style={{ flex: 1, gap: 3, paddingVertical: 2, borderBottomWidth: hairline, borderBottomColor: 'transparent' }}>
        <Text numberOfLines={1} style={{ ...type.body, fontWeight: '600', color: p.text }}>
          {title}
        </Text>
        {other ? (
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted }}>
            {other}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2.5) }}>
          <StatusPill status={item.status} category={item.category} />
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textFaint, flexShrink: 1 }}>
            {[categoryLabel(item.category), item.year].filter(Boolean).join(' · ')}
            {item.rating ? `  ★ ${item.rating}` : ''}
          </Text>
          {item.owned ? <Ionicons name="cube-outline" size={13} color={p.textFaint} accessibilityLabel={t('library.owned')} /> : null}
        </View>
        {ratio != null ? (
          <View style={{ marginTop: 4 }}>
            <ProgressBar value={ratio} height={3} />
          </View>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

/**
 * One-tap add to Queue, with a chevron that reveals the other statuses
 * (e.g. "Already watched" → Completed) without leaving the results.
 */
export function QuickAdd({ category, current, onSelect }: { category: Category; current?: Status; onSelect: (s: Status) => void }) {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  if (current) {
    return (
      <Pressable onPress={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start' }} accessibilityRole="button">
        {open ? (
          <StatusChoices category={category} current={current} onSelect={(s) => { setOpen(false); onSelect(s); }} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="checkmark-circle" size={15} color={p.success} />
            <Text style={{ ...type.label, color: p.text }}>{t('search.inLibrary', { status: statusLabel(current, category) })}</Text>
          </View>
        )}
      </Pressable>
    );
  }
  return (
    <View style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', gap: space(1.5) }}>
        <Pressable
          onPress={() => onSelect('queue')}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: p.ink, paddingHorizontal: space(3.5), height: 32, borderRadius: radius.pill, transform: [{ scale: pressed ? 0.95 : 1 }] })}
        >
          <Ionicons name="add" size={16} color={p.onInk} />
          <Text style={{ ...type.label, color: p.onInk }}>{t('status.queue')}</Text>
        </Pressable>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityLabel={t('a11y.moreStatuses')}
          style={({ pressed }) => ({ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: hairline * 2, borderColor: p.border, transform: [{ scale: pressed ? 0.95 : 1 }] })}
        >
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={p.text} />
        </Pressable>
      </View>
      {open ? <StatusChoices category={category} exclude="queue" onSelect={(s) => { setOpen(false); onSelect(s); }} /> : null}
    </View>
  );
}

function StatusChoices({ category, current, exclude, onSelect }: { category: Category; current?: Status; exclude?: Status; onSelect: (s: Status) => void }) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5) }}>
      {statusesFor(category).filter((s) => s !== exclude).map((s) => (
        <Pressable
          key={s}
          onPress={() => onSelect(s)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(3), height: 30, borderRadius: radius.pill, borderWidth: hairline * 2, borderColor: s === current ? p.ink : p.border }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.status[s] }} />
          <Text style={{ ...type.label, color: p.text }}>{statusLabel(s, category)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
