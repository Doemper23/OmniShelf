import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Input, Muted } from '@/components/ui';
import { t } from '@/i18n';
import { CoverOption, coverOptions, CoverTooLarge, isCoverUrl, pickCoverImage } from '@/lib/coverPicker';
import { useShelf } from '@/store/shelf';
import { hairline, radius, space, type, useTheme } from '@/theme';
import type { ShelfItem } from '@/types';

/**
 * Lets the user choose the cover: any edition we found, an image from the device, or a web link.
 * The chosen cover is kept for good (automatic lookups never replace it).
 */
export function CoverPanel({ item }: { item: ShelfItem }) {
  const p = useTheme();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<CoverOption[] | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setCover = useShelf.getState().setCover;

  useEffect(() => {
    if (!open || options) return;
    const ctrl = new AbortController();
    coverOptions(item, ctrl.signal)
      .then((o) => !ctrl.signal.aborted && setOptions(o))
      .catch(() => !ctrl.signal.aborted && setOptions([]));
    return () => ctrl.abort();
    // The list is looked up once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const upload = async () => {
    setError(null);
    setBusy(true);
    try {
      const data = await pickCoverImage();
      if (data) setCover(item.id, data);
    } catch (e) {
      setError(e instanceof CoverTooLarge ? t('cover.tooLarge') : t('cover.failed'));
    } finally {
      setBusy(false);
    }
  };

  const useLink = () => {
    if (!isCoverUrl(url)) return setError(t('cover.badUrl'));
    setError(null);
    setCover(item.id, url.trim());
    setUrl('');
  };

  if (!open) {
    return <Button label={t('cover.change')} icon="image-outline" variant="secondary" small onPress={() => setOpen(true)} />;
  }
  return (
    <View style={{ gap: space(3) }}>
      {item.coverManual ? <Muted style={{ fontSize: 13 }}>{t('cover.manualNote')}</Muted> : null}
      <Text style={{ ...type.overline, color: p.textMuted }}>{t('cover.options')}</Text>
      {options === null ? <Muted>{t('cover.loading')}</Muted> : null}
      {options && !options.length ? <Muted>{t('cover.none')}</Muted> : null}
      {options?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2.5) }}>
          {options.map((o) => (
            <Pressable
              key={o.url}
              onPress={() => setCover(item.id, o.url)}
              accessibilityRole="button"
              accessibilityLabel={[o.title, o.creator, o.year].filter(Boolean).join(', ')}
              style={({ pressed }) => ({ width: 76, opacity: pressed ? 0.6 : 1 })}
            >
              <Image
                source={{ uri: o.url }}
                style={{ width: 76, height: 114, borderRadius: radius.sm, borderWidth: item.coverUrl === o.url ? 2 : hairline, borderColor: item.coverUrl === o.url ? p.ink : p.border, backgroundColor: p.surfaceAlt }}
                contentFit="cover"
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space(2), flexWrap: 'wrap' }}>
        <Button label={t('cover.upload')} icon="cloud-upload-outline" small onPress={upload} loading={busy} />
        {item.coverUrl ? <Button label={t('cover.auto')} icon="refresh-outline" variant="secondary" small onPress={() => setCover(item.id, undefined)} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: space(2), alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input value={url} onChangeText={setUrl} placeholder={t('cover.urlPlaceholder')} autoCapitalize="none" autoCorrect={false} />
        </View>
        <Button label={t('cover.useUrl')} small variant="secondary" onPress={useLink} />
      </View>
      {error ? <Text style={{ ...type.caption, color: p.danger }}>{error}</Text> : null}
      <Button label={t('cover.close')} small variant="secondary" onPress={() => setOpen(false)} />
    </View>
  );
}
