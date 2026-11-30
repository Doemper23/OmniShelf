import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Chip } from '@/components/ui';
import { categoryLabel, formatDate, locale, t } from '@/i18n';
import { displayTitle } from '@/lib/languages';
import { computeStats } from '@/lib/stats';
import { useTitleLanguage } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { hairline, radius, space, TAB_BAR_SPACE, type, useTheme } from '@/theme';
import { CATEGORY_META } from '@/types';

const CHART_H = 96;

/** Bento layout: one hero tile with the 12-month chart, then compact tiles. */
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
  const tile = { backgroundColor: p.surface, borderRadius: radius.lg, borderWidth: hairline * 2, borderColor: p.border, padding: space(4) } as const;

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingTop: space(2), paddingBottom: TAB_BAR_SPACE, gap: space(3) }}>
      <View style={tile}>
        <Text style={{ ...type.overline, color: p.textFaint }}>{t('stats.last12')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space(2), marginTop: space(2) }}>
          <Text style={{ ...type.display, fontSize: 44, color: p.text }}>{stats.monthly[selected].count}</Text>
          <Text style={{ ...type.body, color: p.textMuted }}>{t('stats.finishedIn', { month: monthName(stats.monthly[selected], 'long') })}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: CHART_H + 20, gap: 4, marginTop: space(3) }}>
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
                  width: '100%',
                  height: Math.max(3, (m.count / maxMonth) * CHART_H),
                  backgroundColor: i === selected ? p.ink : m.count ? p.textFaint : p.surfaceAlt,
                  opacity: i === selected ? 1 : m.count ? 0.45 : 1,
                  borderRadius: 4,
                }}
              />
              <Text style={{ ...type.caption, fontSize: 10, height: 18, lineHeight: 18, color: i === selected ? p.text : p.textFaint }}>{monthName(m, 'narrow')}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
        <Tile value={stats.byStatus.completed} label={t('stats.completed')} dot={p.status.completed} />
        <Tile value={stats.byStatus.in_progress} label={t('stats.inProgress')} dot={p.status.in_progress} />
        <Tile value={stats.byStatus.queue} label={t('stats.queue')} dot={p.status.queue} />
        <Tile value={stats.completedThisYear} label={t('stats.thisYear', { year: new Date().getFullYear() })} />
        <Tile value={stats.averageRating ? stats.averageRating.toFixed(1) : '—'} label={t('stats.avgRating')} suffix={stats.averageRating ? '★' : undefined} />
        <Tile value={stats.owned} label={t('stats.owned')} />
      </View>

      <View style={tile}>
        <Text style={{ ...type.overline, color: p.textFaint, marginBottom: space(3) }}>{t('stats.byCategory')}</Text>
        <View style={{ gap: space(3) }}>
          {stats.byCategory.map(({ category, completed, queued }) => (
            <View key={category} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
              <Text style={{ ...type.label, color: p.text, width: 64 }}>{categoryLabel(category, true)}</Text>
              <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: p.surfaceAlt }}>
                {completed ? <View style={{ width: `${(completed / maxCat) * 100}%`, height: 6, borderRadius: 3, backgroundColor: CATEGORY_META[category].color }} /> : null}
              </View>
              <Text style={{ ...type.label, color: p.text, width: 22, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{completed}</Text>
              <Text style={{ ...type.caption, color: p.textFaint, width: 28, fontVariant: ['tabular-nums'] }}>+{queued}</Text>
            </View>
          ))}
        </View>
        <Text style={{ ...type.caption, color: p.textFaint, marginTop: space(3) }}>{t('stats.byCategoryCaption')}</Text>
      </View>

      {stats.topTags.length ? (
        <View style={tile}>
          <Text style={{ ...type.overline, color: p.textFaint, marginBottom: space(3) }}>{t('library.tags')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {stats.topTags.map((x) => (
              <Chip key={x.tag} label={`#${x.tag}`} count={x.count} />
            ))}
          </View>
        </View>
      ) : null}

      {stats.oldestQueued ? (
        <View style={tile}>
          <Text style={{ ...type.overline, color: p.textFaint }}>{t('stats.waitingLongest')}</Text>
          <Text style={{ ...type.heading, color: p.text, marginTop: space(2) }}>{displayTitle(stats.oldestQueued, lang)}</Text>
          <Text style={{ ...type.caption, color: p.textMuted, marginTop: 2 }}>{t('stats.since', { date: formatDate(stats.oldestQueued.addedAt) })}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function Tile({ value, label, dot, suffix }: { value: number | string; label: string; dot?: string; suffix?: string }) {
  const p = useTheme();
  return (
    <View style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: p.surface, borderRadius: radius.lg, borderWidth: hairline * 2, borderColor: p.border, padding: space(4), gap: space(1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} /> : null}
        <Text style={{ ...type.caption, color: p.textMuted }}>{label}</Text>
      </View>
      <Text style={{ ...type.number, color: p.text }}>
        {value}
        {suffix ? <Text style={{ fontSize: 18, color: p.textFaint }}> {suffix}</Text> : null}
      </Text>
    </View>
  );
}
