import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/theme';
import { CATEGORY_META, Category } from '@/types';

interface Props {
  category: Category;
  title: string;
  coverUrl?: string;
  height: number;
}

/**
 * Cover art, or — when none exists or it fails to load — a cloth-bound "spine"
 * in the category colour with the title printed on it, so the shelf still looks like a shelf.
 */
export function Cover({ category, title, coverUrl, height }: Props) {
  const meta = CATEGORY_META[category];
  const width = Math.round(height * meta.aspect);
  const [failed, setFailed] = useState(false);
  const showImage = coverUrl && !failed;

  return (
    <View style={[styles.frame, { width, height }]}>
      {showImage ? (
        <Image
          source={{ uri: coverUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallback, { backgroundColor: meta.color }]}>
          <View style={styles.band} />
          <Text style={[styles.fallbackTitle, { fontSize: Math.max(9, height / 11) }]} numberOfLines={4}>
            {title}
          </Text>
          <Text style={{ fontSize: height / 7 }}>{meta.icon}</Text>
          <View style={styles.band} />
        </View>
      )}
      {/* Light sheen on the left edge, like a book spine catching light. */}
      <View style={styles.sheen} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.card,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 4,
    shadowOffset: { width: 2, height: 2 },
    elevation: 4,
  },
  fallback: { alignItems: 'center', justifyContent: 'space-evenly', padding: 6 },
  fallbackTitle: {
    color: colors.paper,
    fontFamily: fonts.serif,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 2,
  },
  band: { alignSelf: 'stretch', height: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  sheen: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
});
