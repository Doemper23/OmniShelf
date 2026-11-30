import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { formatOf, spineStyle } from '@/lib/physical';
import { ShelfItem } from '@/types';

interface FaceProps {
  item: ShelfItem;
  title: string;
  width: number;
  height: number;
}

const sans = Platform.select({ web: 'Inter, system-ui, sans-serif', default: undefined });

/** The spine, generated from the item: colour, format band, vertical title in a clean sans. */
export function SpineFace({ item, title, width, height }: FaceProps) {
  const st = spineStyle(item);
  const f = formatOf(item);
  const band = st.band ? Math.max(12, Math.round(height * 0.09)) : 0;
  const font = Math.max(7, Math.min(12, Math.round(width * 0.4)));
  const showText = width >= 9;
  const textLen = height - band - 12;
  const soft = f === 'paperback' || f === 'issue';
  return (
    <View
      style={{
        width,
        height,
        backgroundColor: st.bg,
        borderRadius: soft ? 2 : 3,
        borderWidth: st.edge ? 0.5 : 0,
        borderColor: st.edge,
        overflow: 'hidden',
      }}
    >
      {/* Rounded-spine shading: a soft highlight left of centre, falloff at the edges. */}
      <LinearGradient
        colors={['rgba(0,0,0,0.16)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.18)']}
        locations={[0, 0.28, 0.6, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
      />
      {st.band ? (
        <View style={{ height: band, backgroundColor: st.band.color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {width >= 12 ? (
            <Text numberOfLines={1} style={{ color: st.band.fg, fontSize: 6, fontWeight: '700', letterSpacing: 0.6, width: band + 20, textAlign: 'center', transform: [{ rotate: '90deg' }], fontFamily: sans }}>
              {st.band.text}
            </Text>
          ) : null}
        </View>
      ) : null}
      {showText ? (
        <View
          style={{
            position: 'absolute',
            width: textLen,
            height: width,
            left: (width - textLen) / 2,
            top: band + 6 + (textLen - width) / 2,
            transform: [{ rotate: '90deg' }],
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 4,
            gap: 8,
          }}
        >
          <Text numberOfLines={1} style={{ flex: 1, color: st.fg, fontSize: font, fontWeight: '600', letterSpacing: -0.1, fontFamily: sans }}>
            {title}
          </Text>
          {item.creator && width >= 15 ? (
            <Text numberOfLines={1} style={{ maxWidth: '36%', color: st.fg, opacity: 0.6, fontSize: Math.max(6, font - 3), fontFamily: sans }}>
              {item.creator}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

interface SpineProps extends FaceProps {
  hidden?: boolean;
  onPress: () => void;
}

/** Anything that can report its on-screen rectangle (native view or DOM-backed view). */
export interface Measurable {
  measureInWindow(cb: (x: number, y: number, width: number, height: number) => void): void;
}

/** Pressable spine on the shelf. The ref is used to measure its on-screen position. */
export const Spine = forwardRef<Measurable, SpineProps>(function Spine({ hidden, onPress, ...face }, ref) {
  return (
    <Pressable
      ref={ref as never}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${face.title}${face.item.creator ? `, ${face.item.creator}` : ''}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        opacity: hidden ? 0 : 1,
        transform: [{ translateY: pressed ? -10 : hovered ? -6 : 0 }],
      })}
    >
      <SpineFace {...face} />
    </Pressable>
  );
});
