import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import type { Collection } from '@/types';
import { DetailTabBar } from '@/components/DetailTabBar';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MediaRow } from '@/components/Media';
import { Button, EmptyState, Icon, IconName, Muted, Section } from '@/components/ui';
import { categoryLabel, t } from '@/i18n';
import { confirmAction } from '@/lib/confirm';
import { TOP_LIST_SIZE, useShelf } from '@/store/shelf';
import { space, type, useTheme, webOnly } from '@/theme';
import { CATEGORIES, Category } from '@/types';

export default function ListScreen() {
  const p = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const stored = useShelf((s) => s.collections[id]);
  const items = useShelf((s) => s.items);
  const { removeFromList, moveInList, addToTop, deleteList, updateList } = useShelf.getState();

  // Top 10 lists exist virtually until the first item is added.
  const topCategory = id.startsWith('top10-') ? (id.slice(6) as Category) : undefined;
  const isTop = !!topCategory && CATEGORIES.includes(topCategory);
  const list = useMemo<Collection | undefined>(
    () => stored ?? (isTop ? { id, kind: 'top10', name: 'Top 10', category: topCategory, itemIds: [], createdAt: 0, updatedAt: 0 } : undefined),
    [stored, isTop, id, topCategory],
  );
  const [name, setName] = useState(stored?.name ?? '');
  const [description, setDescription] = useState(stored?.description ?? '');

  const members = useMemo(() => (list?.itemIds ?? []).map((x) => items[x]).filter(Boolean), [list, items]);
  const candidates = useMemo(
    () =>
      isTop
        ? Object.values(items)
            .filter((i) => i.category === topCategory && !list?.itemIds.includes(i.id))
            // Rank what you know: completed and best-rated first.
            .sort((a, b) => Number(b.status === 'completed') - Number(a.status === 'completed') || (b.rating ?? 0) - (a.rating ?? 0))
        : [],
    [items, list, isTop, topCategory],
  );

  if (!list) return <EmptyState icon="list-outline" title={t('item.gone')} />;
  const title = isTop ? t('lists.top10Title', { category: categoryLabel(topCategory!, true) }) : list.name;
  const full = isTop && members.length >= TOP_LIST_SIZE;

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ paddingBottom: space(24) }}>
      <Stack.Screen options={{ title }} />
      {!isTop ? (
        <View style={{ paddingHorizontal: space(4), paddingTop: space(2), gap: space(1) }}>
          <TextInput
            value={name}
            onChangeText={setName}
            onBlur={() => name.trim() && updateList(list.id, { name: name.trim(), description: description.trim() || undefined })}
            style={[{ ...type.title, color: p.text, paddingVertical: space(1) }, webOnly({ outlineStyle: 'none' } as object)]}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t('lists.descriptionPlaceholder')}
            placeholderTextColor={p.textFaint}
            onBlur={() => updateList(list.id, { name: name.trim() || list.name, description: description.trim() || undefined })}
            style={[{ ...type.body, color: p.textMuted, paddingVertical: space(1) }, webOnly({ outlineStyle: 'none' } as object)]}
          />
        </View>
      ) : null}

      {members.length === 0 ? (
        <Muted style={{ paddingHorizontal: space(4), marginTop: space(4) }}>
          {isTop ? t('lists.top10Empty', { category: categoryLabel(topCategory!, true).toLowerCase() }) : t('lists.emptyList')}
        </Muted>
      ) : (
        <View style={{ marginTop: space(3) }}>
          {members.map((item, i) => (
            <MediaRow
              key={item.id}
              item={item}
              prefix={isTop ? <Text style={{ ...type.title, width: 28, textAlign: 'center', color: i < 3 ? p.accent : p.textFaint }}>{i + 1}</Text> : undefined}
              right={
                <View style={{ flexDirection: 'row' }}>
                  <IconBtn name="chevron-up" label={t('a11y.moveUp')} disabled={i === 0} onPress={() => moveInList(list.id, item.id, -1)} />
                  <IconBtn name="chevron-down" label={t('a11y.moveDown')} disabled={i === members.length - 1} onPress={() => moveInList(list.id, item.id, 1)} />
                  <IconBtn name="close" label={t('common.remove')} onPress={() => removeFromList(list.id, item.id)} />
                </View>
              }
            />
          ))}
        </View>
      )}

      {isTop ? (
        <Section title={full ? t('lists.full') : t('lists.addFromLibrary')}>
          {candidates.map((item) => (
            <MediaRow key={item.id} item={item} right={<IconBtn name="add-circle" label={t('common.add')} disabled={full} onPress={() => addToTop(item.id)} />} />
          ))}
        </Section>
      ) : (
        <View style={{ padding: space(4), marginTop: space(6) }}>
          <Button
            label={t('common.delete')}
            variant="danger"
            icon="trash-outline"
            onPress={() =>
              confirmAction(t('lists.deleteConfirm', { name: list.name }), () => {
                deleteList(list.id);
                router.back();
              })
            }
          />
        </View>
      )}
    </ScrollView>
    <DetailTabBar />
    </View>
  );
}

function IconBtn({ name, label, onPress, disabled }: { name: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const p = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} hitSlop={6} style={{ padding: 4 }}>
      <Icon name={name} size={22} color={disabled ? p.border : p.textMuted} />
    </Pressable>
  );
}
