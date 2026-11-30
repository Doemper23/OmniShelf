import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { categoryLabel, statusLabel, t } from '@/i18n';
import { displayTitle, secondaryTitle } from '@/lib/languages';
import { useTitleLanguage } from '@/store/settings';
import { radius, space, type, useTheme } from '@/theme';
import { CATEGORY_META, Category, ShelfItem, STATUSES, Status } from '@/types';
import { Artwork } from './Artwork';
import { ProgressBar } from './ui';

export const openItem = (id: string) => router.push({ pathname: '/item/[id]', params: { id } });

export function progressRatio(item: ShelfItem): number | undefined {
  const pr = item.progress;
  return pr?.total ? pr.current / pr.total : undefined;
}

export function CategoryDot({ category, size = 7 }: { category: Category; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: CATEGORY_META[category].color }} />;
}

export function StatusPill({ status, category }: { status: Status; category?: Category }) {
  const p = useTheme();
  const c = p.status[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: c + '22' }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
      <Text style={{ ...type.caption, color: c }}>{statusLabel(status, category)}</Text>
    </View>
  );
}

/** Grid card: fixed 2:3 frame so posters, games and square albums line up. */
export function MediaCard({ item, width, showStatus }: { item: ShelfItem; width: number; showStatus?: boolean }) {
  const p = useTheme();
  const lang = useTitleLanguage();
  const title = displayTitle(item, lang);
  const ratio = item.status === 'in_progress' ? progressRatio(item) : undefined;
  return (
    <Pressable
      onPress={() => openItem(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${categoryLabel(item.category)}, ${statusLabel(item.status, item.category)}`}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.85 : 1 })}
    >
      <Artwork category={item.category} title={title} uri={item.coverUrl} width={width} aspect={2 / 3} />
      {ratio != null ? (
        <View style={{ marginTop: space(1.5) }}>
          <ProgressBar value={ratio} />
        </View>
      ) : null}
      <Text numberOfLines={1} style={{ ...type.label, color: p.text, marginTop: space(2) }}>
        {title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
        <CategoryDot category={item.category} size={6} />
        <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted, flexShrink: 1 }}>
          {showStatus ? statusLabel(item.status, item.category) : [categoryLabel(item.category), item.year].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

/** Compact list row. */
export function MediaRow({ item, prefix, right, onPress }: { item: ShelfItem; prefix?: ReactNode; right?: ReactNode; onPress?: () => void }) {
  const p = useTheme();
  const lang = useTitleLanguage();
  const title = displayTitle(item, lang);
  const other = secondaryTitle(item, lang);
  const ratio = item.status === 'in_progress' ? progressRatio(item) : undefined;
  return (
    <Pressable
      onPress={onPress ?? (() => openItem(item.id))}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(2.5), paddingHorizontal: space(4), opacity: pressed ? 0.8 : 1 })}
    >
      {prefix}
      <Artwork category={item.category} title={title} uri={item.coverUrl} width={44} aspect={2 / 3} rounded={radius.sm} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ ...type.body, fontWeight: '600', color: p.text }}>
          {title}
        </Text>
        {other ? (
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted, fontStyle: 'italic' }}>
            {other}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <StatusPill status={item.status} category={item.category} />
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textFaint, flexShrink: 1 }}>
            {[categoryLabel(item.category), item.year].filter(Boolean).join(' · ')}
            {item.rating ? `  ★ ${item.rating}` : ''}
          </Text>
          {item.owned ? <Ionicons name="cube-outline" size={13} color={p.textFaint} accessibilityLabel={t('library.owned')} /> : null}
        </View>
        {ratio != null ? <ProgressBar value={ratio} height={3} /> : null}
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="checkmark-circle" size={16} color={p.success} />
            <Text style={{ ...type.label, color: p.success }}>{t('search.inLibrary', { status: statusLabel(current, category) })}</Text>
          </View>
        )}
      </Pressable>
    );
  }
  return (
    <View style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <Pressable
          onPress={() => onSelect('queue')}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: p.accent, paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.pill, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="add" size={16} color={p.onAccent} />
          <Text style={{ ...type.label, color: p.onAccent }}>{t('status.queue')}</Text>
        </Pressable>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityLabel="More statuses"
          style={({ pressed }) => ({ paddingHorizontal: space(2.5), paddingVertical: space(1.5), borderRadius: radius.pill, backgroundColor: p.surfaceAlt, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={p.text} />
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
      {STATUSES.filter((s) => s !== exclude).map((s) => (
        <Pressable
          key={s}
          onPress={() => onSelect(s)}
          style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.pill, borderWidth: 1, borderColor: s === current ? p.status[s] : p.border, backgroundColor: s === current ? p.status[s] + '22' : 'transparent' }}
        >
          <Text style={{ ...type.label, color: p.status[s] }}>{statusLabel(s, category)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
