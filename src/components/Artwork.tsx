import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { categoryLabel } from '@/i18n';
import { useCover } from '@/lib/covers';
import { hash } from '@/lib/physical';
import { hairline, radius, useTheme } from '@/theme';
import { CATEGORY_META, Category } from '@/types';

interface Props {
  category: Category;
  title: string;
  uri?: string;
  width: number;
  /** Used to look up a better cover when `uri` is missing or fails to load. */
  year?: number;
  creator?: string;
  /** Frame aspect (w/h). Defaults to the category's natural aspect. */
  aspect?: number;
  rounded?: number;
}

/**
 * Cover art in a frame of any aspect. Order of preference:
 * 1. the item's cover, 2. one found by the cover service (also when the first fails to load),
 * 3. a generated cover (gradient + title), so nothing ever shows an empty box.
 * When the artwork's natural shape differs from the frame (a square album in a 2:3 grid cell)
 * it is shown whole over a blurred, zoomed copy of itself.
 */
export function Artwork({ category, title, uri, width, year, creator, aspect, rounded = radius.md }: Props) {
  const p = useTheme();
  const meta = CATEGORY_META[category];
  const frame = aspect ?? meta.aspect;
  const height = Math.round(width / frame);
  const mismatch = Math.abs(frame - meta.aspect) > 0.05;
  const [failedUri, setFailedUri] = useState<string>();

  const own = uri && uri !== failedUri ? uri : undefined;
  const found = useCover({ category, title, year, creator, coverUrl: own });
  const shown = found && found !== failedUri ? found : undefined;

  return (
    <View style={{ width, height, borderRadius: rounded, overflow: 'hidden', backgroundColor: p.surfaceAlt, borderWidth: hairline, borderColor: p.border }}>
      {shown ? (
        <>
          {mismatch ? <Image source={{ uri: shown }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={24} /> : null}
          <Image
            source={{ uri: shown }}
            style={StyleSheet.absoluteFill}
            contentFit={mismatch ? 'contain' : 'cover'}
            transition={120}
            onError={() => setFailedUri(shown)}
            accessibilityLabel={title}
          />
        </>
      ) : (
        <GeneratedCover category={category} title={title} width={width} />
      )}
    </View>
  );
}

/** Deterministic cover for items without artwork: same title, same cover. */
function GeneratedCover({ category, title, width }: { category: Category; title: string; width: number }) {
  const meta = CATEGORY_META[category];
  const h = hash(category + title);
  const h0 = h % 360;
  const h1 = (h0 + 35 + ((h >> 8) % 40)) % 360;
  const pad = Math.max(5, Math.round(width * 0.09));
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[`hsl(${h0}, 58%, 46%)`, `hsl(${h1}, 52%, 26%)`]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {width >= 44 ? (
        <View style={{ position: 'absolute', top: pad, left: pad, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={Math.max(10, Math.min(16, width / 8))} color="rgba(255,255,255,0.8)" />
          {width >= 96 ? <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 }}>{categoryLabel(category).toUpperCase()}</Text> : null}
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: pad, right: pad, bottom: pad }}>
        {width >= 44 ? (
          <Text numberOfLines={4} style={{ color: '#fff', fontSize: Math.max(9, Math.min(24, width / 8.5)), fontWeight: '700', letterSpacing: -0.4, lineHeight: Math.max(11, Math.min(28, width / 7)) }}>
            {title}
          </Text>
        ) : (
          <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={Math.max(12, width / 2.2)} color="rgba(255,255,255,0.9)" style={{ alignSelf: 'center' }} />
        )}
      </View>
    </View>
  );
}
