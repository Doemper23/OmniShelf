import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Artwork } from '@/components/Artwork';
import { CategoryDot } from '@/components/Media';
import { Button, Card, Icon, Input, Muted, Section } from '@/components/ui';
import { categoryLabel, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { limitFor } from '@/lib/monetization';
import { topListId, TOP_LIST_SIZE, useShelf } from '@/store/shelf';
import { radius, space, type, useTheme } from '@/theme';
import { CATEGORIES, Collection, ShelfItem } from '@/types';

const openList = (id: string) => router.push({ pathname: '/list/[id]', params: { id } });

export default function ListsScreen() {
  const p = useTheme();
  const collections = useShelf((s) => s.collections);
  const items = useShelf((s) => s.items);
  const createList = useShelf((s) => s.createList);
  const [name, setName] = useState('');
  const custom = useMemo(
    () => Object.values(collections).filter((c) => c.kind === 'list').sort((a, b) => b.updatedAt - a.updatedAt),
    [collections],
  );
  const limit = limitFor('customLists');
  const atLimit = custom.length >= limit;

  const create = () => {
    if (!name.trim() || atLimit) return;
    const list = createList(name);
    track('list_created');
    setName('');
    openList(list.id);
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
      <Section title={t('lists.custom')} style={{ marginTop: space(2) }}>
        <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
          <View style={{ flexDirection: 'row', gap: space(2), alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Input value={name} onChangeText={setName} placeholder={t('lists.namePlaceholder')} onSubmitEditing={create} returnKeyType="done" icon="add-circle-outline" />
            </View>
            <Button label={t('common.create')} small onPress={create} disabled={!name.trim() || atLimit} />
          </View>
          {atLimit ? <Muted style={{ fontSize: 13 }}>{t('lists.limitReached', { count: limit })}</Muted> : null}
          {custom.length === 0 ? <Muted>{t('lists.emptyCustom')}</Muted> : null}
          {custom.map((c) => (
            <ListCard key={c.id} list={c} items={items} />
          ))}
        </View>
      </Section>

      <Section title={t('lists.top10')}>
        <View style={{ paddingHorizontal: space(4), gap: space(2) }}>
          {CATEGORIES.map((cat) => {
            const list = collections[topListId(cat)];
            const n = list?.itemIds.length ?? 0;
            return (
              <Pressable
                key={cat}
                onPress={() => openList(topListId(cat))}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3.5), borderRadius: radius.md, backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, opacity: pressed ? 0.85 : 1 })}
              >
                <CategoryDot category={cat} size={10} />
                <Text style={{ ...type.body, fontWeight: '600', color: p.text, flex: 1 }}>{t('lists.top10Title', { category: categoryLabel(cat, true) })}</Text>
                <Text style={{ ...type.label, color: n ? p.text : p.textFaint }}>
                  {n}/{TOP_LIST_SIZE}
                </Text>
                <Icon name="chevron-forward" size={18} color={p.textFaint} />
              </Pressable>
            );
          })}
        </View>
      </Section>
    </ScrollView>
  );
}

function ListCard({ list, items }: { list: Collection; items: Record<string, ShelfItem> }) {
  const p = useTheme();
  const covers = list.itemIds.map((id) => items[id]).filter(Boolean).slice(0, 4);
  const cats = Array.from(new Set(list.itemIds.map((id) => items[id]?.category).filter(Boolean)));
  return (
    <Card onPress={() => openList(list.id)} style={{ flexDirection: 'row', gap: space(3), alignItems: 'center', padding: space(3) }}>
      <View style={{ width: 76, height: 76, flexDirection: 'row', flexWrap: 'wrap', gap: 2, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: p.surfaceAlt }}>
        {covers.map((i) => (
          <Artwork key={i.id} category={i.category} title={i.title} uri={i.coverUrl} width={37} aspect={1} rounded={0} />
        ))}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={{ ...type.heading, color: p.text }}>
          {list.name}
        </Text>
        {list.description ? (
          <Text numberOfLines={1} style={{ ...type.caption, color: p.textMuted }}>
            {list.description}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {cats.map((c) => (
            <CategoryDot key={c} category={c!} size={7} />
          ))}
          <Text style={{ ...type.caption, color: p.textFaint, marginLeft: cats.length ? 4 : 0 }}>{t('common.items', { count: list.itemIds.length })}</Text>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color={p.textFaint} />
    </Card>
  );
}
