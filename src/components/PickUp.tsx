import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, PanResponder, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoryLabel, t, TKey } from '@/i18n';
import { formatOf, physicalSize, spineStyle } from '@/lib/physical';
import { hairline, radius, space, type, useTheme } from '@/theme';
import { ShelfItem } from '@/types';
import { Artwork } from './Artwork';
import { StatusPill } from './Media';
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
const spring = (v: Animated.Value, toValue: number, cfg: Partial<Animated.SpringAnimationConfig> = {}) =>
  Animated.spring(v, { toValue, useNativeDriver: native, damping: 16, stiffness: 140, mass: 0.9, ...cfg });

/**
 * Taking an item off the shelf.
 * 1. The spine morphs into the front cover: a non-uniform scale from the spine's
 *    footprint to the cover, a spring-driven swing (rotateY 70° → 0°) and the spine
 *    colour dissolving into the artwork, while the page behind blurs.
 * 2. In hand it floats gently; dragging tilts it in 3D with a moving light sheen;
 *    pulling down puts it back. Vinyl records slide out and spin.
 * 3. Putting it back runs the morph in reverse into the gap on the shelf.
 */
export function PickUp({ item, title, origin, onOpen, onClose }: Props) {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { width: sw, height: sh } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [sheet] = useState(() => new Animated.Value(0));
  const [record] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  const [tilt] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [reduceMotion, setReduceMotion] = useState(false);

  const f = formatOf(item);
  const size = physicalSize(item);
  const st = spineStyle(item);
  const isCase = !!st.band;
  const isVinyl = f === 'vinyl';

  const maxW = Math.min(sw * (size.frontAspect >= 1 ? 0.66 : 0.6), 340);
  const faceW = Math.min(maxW, sh * 0.46 * size.frontAspect);
  const faceH = faceW / size.frontAspect;
  const cx = sw / 2 - (isVinyl ? faceW * 0.16 : 0);
  const cy = insets.top + Math.max(faceH / 2 + 56, sh * 0.36);
  const dx = origin.x + origin.width / 2 - cx;
  const dy = origin.y + origin.height / 2 - cy;
  const sx = origin.width / faceW;
  const sy = origin.height / faceH;

  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        setReduceMotion(!!reduced);
        const enter = reduced
          ? Animated.timing(progress, { toValue: 1, duration: 200, useNativeDriver: native })
          : spring(progress, 1, { damping: 14, stiffness: 120 });
        Animated.parallel([enter, Animated.sequence([Animated.delay(reduced ? 0 : 220), spring(sheet, 1, { damping: 20 })])]).start(() => {
          if (reduced || cancelled) return;
          loops = [
            Animated.loop(
              Animated.sequence([
                Animated.timing(bob, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
                Animated.timing(bob, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
              ]),
            ),
          ];
          if (isVinyl) {
            spring(record, 1, { damping: 12 }).start();
            loops.push(Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: native })));
          }
          loops.forEach((l) => l.start());
        });
      });
    return () => {
      cancelled = true;
      loops.forEach((l) => l.stop());
    };
  }, [progress, sheet, record, spin, bob, isVinyl]);

  const close = (then: () => void) => {
    bob.stopAnimation();
    spin.stopAnimation();
    Animated.parallel([
      spring(tilt.x, 0),
      spring(tilt.y, 0),
      Animated.timing(sheet, { toValue: 0, duration: 180, useNativeDriver: native }),
      Animated.timing(record, { toValue: 0, duration: 180, useNativeDriver: native }),
    ]).start(() =>
      (reduceMotion
        ? Animated.timing(progress, { toValue: 0, duration: 160, useNativeDriver: native })
        : spring(progress, 0, { damping: 18, stiffness: 170, overshootClamping: true })
      ).start(then),
    );
  };

  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderMove: (_e, g) => tilt.setValue({ x: g.dx, y: g.dy }),
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 120 || g.vy > 1.2) close(onClose);
      else Animated.parallel([spring(tilt.x, 0, { damping: 11 }), spring(tilt.y, 0, { damping: 11 })]).start();
    },
  });

  const range = [0, 1];
  const morph = {
    transform: [
      { perspective: 1000 },
      { translateX: progress.interpolate({ inputRange: range, outputRange: [dx, 0] }) },
      { translateY: Animated.add(progress.interpolate({ inputRange: range, outputRange: [dy, 0] }), Animated.multiply(tilt.y, 0.35)) },
      { translateY: bob.interpolate({ inputRange: range, outputRange: [0, -6] }) },
      { rotateY: progress.interpolate({ inputRange: range, outputRange: ['70deg', '0deg'] }) },
      { rotateY: tilt.x.interpolate({ inputRange: [-200, 200], outputRange: ['-22deg', '22deg'], extrapolate: 'clamp' }) },
      { rotateX: tilt.y.interpolate({ inputRange: [-200, 200], outputRange: ['16deg', '-16deg'], extrapolate: 'clamp' }) },
      { rotateX: bob.interpolate({ inputRange: range, outputRange: ['0deg', '2deg'] }) },
      { scaleX: progress.interpolate({ inputRange: range, outputRange: [sx, 1] }) },
      { scaleY: progress.interpolate({ inputRange: range, outputRange: [sy, 1] }) },
    ],
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={() => close(onClose)} statusBarTranslucent>
      {/* Backdrop: the page blurs and lightens behind the item. */}
      <Animated.View style={{ position: 'absolute', inset: 0, opacity: progress.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
        <BlurView intensity={40} tint={p.scheme === 'dark' ? 'dark' : 'light'} style={{ flex: 1, backgroundColor: p.overlay }}>
          <Pressable style={{ flex: 1 }} onPress={() => close(onClose)} accessibilityLabel={t('shelf.putBack')} />
        </BlurView>
      </Animated.View>

      <Animated.View
        {...pan.panHandlers}
        style={[{ position: 'absolute', left: cx - faceW / 2, top: cy - faceH / 2, width: faceW, height: faceH }, morph]}
      >
        {isVinyl ? (
          <Animated.View
            style={{
              position: 'absolute',
              top: faceH * 0.03,
              left: faceW * 0.03,
              width: faceH * 0.94,
              height: faceH * 0.94,
              transform: [
                { translateX: record.interpolate({ inputRange: [0, 1], outputRange: [0, faceW * 0.3] }) },
                { rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
              ],
            }}
          >
            <View style={{ flex: 1, borderRadius: faceH, backgroundColor: '#111113', alignItems: 'center', justifyContent: 'center' }}>
              {[0.9, 0.78, 0.66, 0.54].map((r) => (
                <View key={r} style={{ position: 'absolute', width: faceH * 0.94 * r, height: faceH * 0.94 * r, borderRadius: faceH, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }} />
              ))}
              <View style={{ width: faceH * 0.3, height: faceH * 0.3, borderRadius: faceH, backgroundColor: st.bg, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ position: 'absolute', top: 6, width: 14, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.6)' }} />
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#111113' }} />
              </View>
            </View>
          </Animated.View>
        ) : null}

        <View
          style={{
            flex: 1,
            borderRadius: isCase ? 10 : 6,
            overflow: 'hidden',
            backgroundColor: isCase ? st.band!.color : '#000',
            padding: isCase ? 4 : 0,
            paddingTop: isCase ? 16 : 0,
            borderWidth: hairline,
            borderColor: 'rgba(0,0,0,0.12)',
            shadowColor: '#000',
            shadowOpacity: p.scheme === 'light' ? 0.22 : 0.55,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 22 },
            elevation: 16,
          }}
        >
          {isCase ? (
            <Text style={{ position: 'absolute', top: 2, alignSelf: 'center', color: st.band!.fg, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }}>{st.band!.text}</Text>
          ) : null}
          <Artwork
            category={item.category}
            title={title}
            uri={item.coverUrl}
            year={item.year}
            creator={item.creator}
            width={faceW - (isCase ? 8 : 0)}
            aspect={(faceW - (isCase ? 8 : 0)) / (faceH - (isCase ? 20 : 0))}
            rounded={isCase ? 6 : 0}
          />
          {/* Spine colour dissolving into the cover during the morph. */}
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', inset: 0, backgroundColor: st.bg, opacity: progress.interpolate({ inputRange: [0, 0.45], outputRange: [1, 0], extrapolate: 'clamp' }) }}
          />
          {/* Moving light sheen that follows the tilt. */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -faceH * 0.2,
              bottom: -faceH * 0.2,
              width: faceW * 0.7,
              opacity: 0.55,
              transform: [
                { translateX: Animated.add(tilt.x.interpolate({ inputRange: [-200, 200], outputRange: [-faceW * 0.9, faceW * 1.1], extrapolate: 'clamp' }), progress.interpolate({ inputRange: range, outputRange: [-faceW, 0] })) },
                { rotate: '18deg' },
              ],
            }}
          >
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
          </Animated.View>
          {/* Hinge line on books and CD cases. */}
          {f === 'hardcover' || f === 'paperback' || f === 'tpb' || f === 'cd' ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 }}>
              <LinearGradient colors={['rgba(0,0,0,0.28)', 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
            </View>
          ) : null}
        </View>
      </Animated.View>

      {/* Glass sheet with the essentials. */}
      <Animated.View
        style={{
          position: 'absolute',
          left: space(3),
          right: space(3),
          bottom: Math.max(insets.bottom, space(3)),
          borderRadius: radius.xl,
          overflow: 'hidden',
          borderWidth: hairline,
          borderColor: p.border,
          opacity: sheet,
          transform: [{ translateY: sheet.interpolate({ inputRange: range, outputRange: [60, 0] }) }],
        }}
      >
        <BlurView intensity={60} tint={p.scheme === 'dark' ? 'dark' : 'light'} style={{ backgroundColor: p.glass, padding: space(5), gap: space(1.5) }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: p.borderStrong, marginBottom: space(2) }} />
          <Text numberOfLines={2} style={{ ...type.title, color: p.text }}>
            {title}
          </Text>
          <Text style={{ ...type.body, color: p.textMuted }}>
            {[item.creator, item.year].filter(Boolean).join(' · ')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), marginTop: space(1) }}>
            <StatusPill status={item.status} category={item.category} />
            <Text style={{ ...type.caption, color: p.textFaint }}>
              {categoryLabel(item.category)} · {t(`format.${f}` as TKey)}
            </Text>
            {item.rating ? <Text style={{ ...type.caption, color: p.textFaint }}>★ {item.rating}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(4) }}>
            <Button label={t('shelf.openDetails')} icon="arrow-forward" onPress={() => close(onOpen)} style={{ flex: 1 }} />
            <Button label={t('shelf.putBack')} variant="secondary" onPress={() => close(onClose)} style={{ flex: 1 }} />
          </View>
          <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center', marginTop: space(2) }}>{t('shelf.dragHint')}</Text>
        </BlurView>
      </Animated.View>
    </Modal>
  );
}
