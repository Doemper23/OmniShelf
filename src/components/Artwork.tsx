import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hairline, radius, useTheme } from '@/theme';
import { CATEGORY_META, Category } from '@/types';

interface Props {
  category: Category;
  title: string;
  uri?: string;
  width: number;
  /** Frame aspect (w/h). Defaults to the category's natural aspect. */
  aspect?: number;
  rounded?: number;
}

/**
 * Cover art in a frame of any aspect. When the artwork's natural shape differs from
 * the frame (a square album cover in a 2:3 grid cell), it is shown whole ("contain")
 * over a blurred, zoomed copy of itself — so mixed grids stay aligned without cropping.
 */
export function Artwork({ category, title, uri, width, aspect, rounded = radius.md }: Props) {
  const p = useTheme();
  const meta = CATEGORY_META[category];
  const frame = aspect ?? meta.aspect;
  const height = Math.round(width / frame);
  const mismatch = Math.abs(frame - meta.aspect) > 0.05;
  const [failed, setFailed] = useState(false);

  return (
    <View style={{ width, height, borderRadius: rounded, overflow: 'hidden', backgroundColor: p.surfaceAlt, borderWidth: hairline, borderColor: p.border }}>
      {uri && !failed ? (
        <>
          {mismatch ? (
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={24} />
          ) : null}
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit={mismatch ? 'contain' : 'cover'}
            transition={120}
            onError={() => setFailed(true)}
            accessibilityLabel={title}
          />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
          <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={Math.max(16, width / 5)} color={p.textFaint} />
          {width >= 80 ? (
            <Text numberOfLines={3} style={[styles.phTitle, { color: p.textMuted, fontSize: Math.max(10, width / 11) }]}>
              {title}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { alignItems: 'center', justifyContent: 'center', padding: 8, gap: 6 },
  phTitle: { fontWeight: '600', textAlign: 'center', letterSpacing: -0.2 },
});
