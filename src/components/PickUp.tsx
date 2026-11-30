import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { categoryLabel, t, TKey } from '@/i18n';
import { formatOf, physicalSize, spineStyle } from '@/lib/physical';
import { radius, space, type, useTheme } from '@/theme';
import { ShelfItem } from '@/types';
import { Artwork } from './Artwork';
import { SpineFace } from './Spine';
import { Button } from './ui';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Props {
  item: ShelfItem;
  title: string;
  origin: Rect;
  onOpen: () => void;
  onClose: () => void;
}

const native = Platform.OS !== 'web';

/**
 * "Take it off the shelf": the spine slides out and turns towards you (rotateY),
 * handing over to the front cover at the halfway point. Vinyl also slides its record
 * out of the sleeve. Reversed when put back.
 */
export function PickUp({ item, title, origin, onOpen, onClose }: Props) {
  const p = useTheme();
  const { width: sw, height: sh } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [record] = useState(() => new Animated.Value(0));
  const f = formatOf(item);
  const size = physicalSize(item);
  const st = spineStyle(item);

  // Face size: fit ~65% of the width and ~48% of the height.
  const maxW = Math.min(sw * (size.frontAspect >= 1 ? 0.62 : 0.6), 320);
  const faceW = Math.min(maxW, sh * 0.48 * size.frontAspect);
  const faceH = faceW / size.frontAspect;
  const cx = sw / 2;
  const cy = Math.min(sh * 0.4, faceH / 2 + 80);
  const dx = origin.x + origin.width / 2 - cx;
  const dy = origin.y + origin.height / 2 - cy;
  const isCase = !!st.band;

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(() => {
      if (f === 'vinyl') Animated.spring(record, { toValue: 1, useNativeDriver: native, friction: 7 }).start();
    });
  }, [progress, record, f]);

  const close = (then: () => void) => {
    Animated.timing(record, { toValue: 0, duration: 160, useNativeDriver: native }).start(() =>
      Animated.timing(progress, { toValue: 0, duration: 460, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }).start(then),
    );
  };

  const half = [0, 0.5, 1];
  const spineStyleAnim = {
    position: 'absolute' as const,
    left: cx - origin.width / 2,
    top: cy - origin.height / 2,
    opacity: progress.interpolate({ inputRange: [0, 0.49, 0.5, 1], outputRange: [1, 1, 0, 0] }),
    transform: [
      { perspective: 900 },
      { translateX: progress.interpolate({ inputRange: half, outputRange: [dx, dx * 0.35, 0] }) },
      { translateY: progress.interpolate({ inputRange: half, outputRange: [dy, dy * 0.35 - 30, 0] }) },
      { rotateY: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '90deg'] }) },
    ],
  };
  const startScale = Math.max(0.2, origin.height / faceH);
  const faceAnim = {
    position: 'absolute' as const,
    left: cx - faceW / 2,
    top: cy - faceH / 2,
    width: faceW,
    height: faceH,
    opacity: progress.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [0, 0, 1, 1] }),
    transform: [
      { perspective: 900 },
      { translateX: progress.interpolate({ inputRange: half, outputRange: [dx, dx * 0.35, 0] }) },
      { translateY: progress.interpolate({ inputRange: half, outputRange: [dy, dy * 0.35 - 30, 0] }) },
      { scale: progress.interpolate({ inputRange: half, outputRange: [startScale, (startScale + 1) / 2, 1] }) },
      { rotateY: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-90deg', '-90deg', '0deg'] }) },
    ],
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={() => close(onClose)}>
      <Animated.View style={{ position: 'absolute', inset: 0, backgroundColor: p.overlay, opacity: progress.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
        <Pressable style={{ flex: 1 }} onPress={() => close(onClose)} accessibilityLabel={t('shelf.putBack')} />
      </Animated.View>

      <Animated.View style={spineStyleAnim} pointerEvents="none">
        <SpineFace item={item} title={title} width={origin.width} height={origin.height} />
      </Animated.View>

      <Animated.View style={faceAnim} pointerEvents="none">
        {f === 'vinyl' ? (
          // The record slides out of the sleeve to the right.
          <Animated.View
            style={{
              position: 'absolute',
              top: faceH * 0.03,
              left: faceW * 0.03,
              width: faceH * 0.94,
              height: faceH * 0.94,
              borderRadius: faceH,
              backgroundColor: '#111114',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.22)',
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ translateX: record.interpolate({ inputRange: [0, 1], outputRange: [0, faceW * 0.38] }) }],
            }}
          >
            {[0.86, 0.72, 0.58].map((r) => (
              <View key={r} style={{ position: 'absolute', width: faceH * 0.94 * r, height: faceH * 0.94 * r, borderRadius: faceH, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }} />
            ))}
            <View style={{ width: faceH * 0.3, height: faceH * 0.3, borderRadius: faceH, backgroundColor: st.bg, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#0d0d0f' }} />
            </View>
          </Animated.View>
        ) : null}

        <View
          style={{
            width: faceW,
            height: faceH,
            borderRadius: isCase ? 8 : f === 'cd' ? 4 : 3,
            overflow: 'hidden',
            backgroundColor: isCase ? st.band!.color : '#000',
            padding: isCase ? 5 : f === 'cd' ? 4 : 0,
            paddingTop: isCase ? 18 : f === 'cd' ? 4 : 0,
            shadowColor: '#000',
            shadowOpacity: 0.5,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 16 },
            elevation: 12,
          }}
        >
          {isCase ? (
            <Text style={{ position: 'absolute', top: 3, alignSelf: 'center', color: st.band!.fg, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>{st.band!.text}</Text>
          ) : null}
          <Artwork
            category={item.category}
            title={title}
            uri={item.coverUrl}
            width={faceW - (isCase ? 10 : f === 'cd' ? 8 : 0)}
            aspect={(faceW - (isCase ? 10 : f === 'cd' ? 8 : 0)) / (faceH - (isCase ? 23 : f === 'cd' ? 8 : 0))}
            rounded={isCase ? 3 : 2}
          />
          {/* Book hinge / CD case hinge highlight on the left edge. */}
          {f === 'hardcover' || f === 'paperback' || f === 'tpb' || f === 'cd' ? (
            <View style={{ position: 'absolute', left: f === 'cd' ? 4 : 0, top: 0, bottom: 0, width: f === 'cd' ? 10 : 7, backgroundColor: f === 'cd' ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.22)' }} />
          ) : null}
        </View>
      </Animated.View>

      <Animated.View
        style={{
          position: 'absolute',
          left: space(5),
          right: space(5),
          top: cy + faceH / 2 + space(6),
          alignItems: 'center',
          gap: space(1),
          opacity: progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0, 0, 1] }),
        }}
      >
        <Text numberOfLines={2} style={{ ...type.title, color: '#fff', textAlign: 'center' }}>
          {title}
        </Text>
        <Text style={{ ...type.label, color: 'rgba(255,255,255,0.75)', textAlign: 'center' }}>
          {[item.creator, item.year, `${categoryLabel(item.category)} · ${t(`format.${f}` as TKey)}`].filter(Boolean).join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(4) }}>
          <Button label={t('shelf.openDetails')} small icon="open-outline" onPress={() => close(onOpen)} />
          <Button label={t('shelf.putBack')} small variant="secondary" icon="return-down-back-outline" onPress={() => close(onClose)} style={{ borderRadius: radius.md }} />
        </View>
      </Animated.View>
    </Modal>
  );
}
