import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Card, Chip } from '@/components/ui';
import { categoryLabel, formatDate, locale, t } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { computeStats } from '@/lib/stats';
import { useTitleLanguage } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { radius, space, type, useTheme } from '@/theme';
import { CATEGORY_META } from '@/types';

const CHART_H = 120;

export default function StatsScreen() {
  const p = useTheme();
  const items = useShelf((s) => s.items);
  const lang = useTitleLanguage();
  const stats = useMemo(() => computeStats(Object.values(items)), [items]);
  const [month, setMonth] = useState<number | null>(null);
  const maxCat = Math.max(1, ...stats.byCategory.map((c) => c.completed));
  const maxMonth = Math.max(1, ...stats.monthly.map((m) => m.count));
  const selected = month ?? stats.monthly.length - 1;
  const monthName = (m: { year: number; month: number }, style: 'short' | 'narrow' | 'long') =>
    new Date(m.year, m.month, 1).toLocaleDateString(locale, { month: style });

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        <Tile value={stats.byStatus.completed} label={t('stats.completed')} color={p.status.completed} />
        <Tile value={stats.byStatus.in_progress} label={t('stats.inProgress')} color={p.status.in_progress} />
        <Tile value={stats.byStatus.queue} label={t('stats.queue')} color={p.status.queue} />
        <Tile value={stats.completedThisYear} label={t('stats.thisYear', { year: new Date().getFullYear() })} />
        <Tile value={stats.averageRating ? `${stats.averageRating.toFixed(1)}★` : '—'} label={t('stats.avgRating')} />
        <Tile value={stats.byStatus.dropped} label={t('stats.dropped')} color={p.status.dropped} />
        <Tile value={stats.owned} label={t('stats.owned')} />
      </View>

      <Text style={{ ...type.heading, color: p.text, marginTop: space(7), marginBottom: space(3) }}>{t('stats.byCategory')}</Text>
      <Card style={{ gap: space(3) }}>
        {stats.byCategory.map(({ category, completed, queued }) => (
          <View key={category} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
            <Text style={{ ...type.label, color: p.text, width: 70 }}>{categoryLabel(category, true)}</Text>
            <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: p.surfaceAlt }}>
              {completed ? (
                <View style={{ width: `${(completed / maxCat) * 100}%`, height: 10, borderRadius: 5, backgroundColor: CATEGORY_META[category].color }} />
              ) : null}
            </View>
            <Text style={{ ...type.label, color: p.text, width: 26, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{completed}</Text>
            <Text style={{ ...type.caption, color: p.textFaint, width: 30, fontVariant: ['tabular-nums'] }}>+{queued}</Text>
          </View>
        ))}
        <Text style={{ ...type.caption, color: p.textFaint }}>{t('stats.byCategoryCaption')}</Text>
      </Card>

      <Text style={{ ...type.heading, color: p.text, marginTop: space(7), marginBottom: space(3) }}>{t('stats.last12')}</Text>
      <Card>
        <Text style={{ ...type.body, color: p.textMuted }}>
          <Text style={{ ...type.title, color: p.text }}>{stats.monthly[selected].count}</Text>{' '}
          {t('stats.finishedIn', { month: monthName(stats.monthly[selected], 'long') })}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: CHART_H + 22, gap: 3, marginTop: space(3) }}>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 20, height: 1, backgroundColor: p.border }} />
          {stats.monthly.map((m, i) => (
            <Pressable
              key={m.key}
              onPress={() => setMonth(i)}
              onHoverIn={() => setMonth(i)}
              accessibilityLabel={`${monthName(m, 'long')}: ${m.count}`}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}
            >
              <View
                style={{
                  width: '70%',
                  height: m.count ? Math.max(4, (m.count / maxMonth) * CHART_H) : 0,
                  backgroundColor: p.accent,
                  opacity: i === selected ? 1 : 0.45,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
              <Text style={{ ...type.caption, fontSize: 10, height: 20, lineHeight: 20, color: i === selected ? p.text : p.textFaint }}>
                {monthName(m, 'narrow')}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {stats.topTags.length ? (
        <>
          <Text style={{ ...type.heading, color: p.text, marginTop: space(7), marginBottom: space(3) }}>{t('library.tags')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {stats.topTags.map((x) => (
              <Chip key={x.tag} label={`#${x.tag}`} count={x.count} />
            ))}
          </View>
        </>
      ) : null}

      {stats.oldestQueued ? (
        <>
          <Text style={{ ...type.heading, color: p.text, marginTop: space(7), marginBottom: space(3) }}>{t('stats.waitingLongest')}</Text>
          <Card>
            <Text style={{ ...type.heading, color: p.text }}>{displayTitle(stats.oldestQueued, lang)}</Text>
            <Text style={{ ...type.caption, color: p.textMuted, marginTop: 4 }}>{t('stats.since', { date: formatDate(stats.oldestQueued.addedAt) })}</Text>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

function Tile({ value, label, color }: { value: number | string; label: string; color?: string }) {
  const p = useTheme();
  return (
    <View style={{ flexGrow: 1, minWidth: '30%', backgroundColor: p.surface, borderRadius: radius.lg, padding: space(3.5), borderWidth: 1, borderColor: p.border }}>
      <Text style={{ ...type.title, color: color ?? p.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ ...type.caption, color: p.textMuted, marginTop: 2 }}>{label}</Text>
    </View>
  );
}
