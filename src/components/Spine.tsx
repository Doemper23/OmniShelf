import { forwardRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatOf, spineStyle } from '@/lib/physical';
import { ShelfItem } from '@/types';

interface FaceProps {
  item: ShelfItem;
  title: string;
  width: number;
  height: number;
}

/** The visual spine, generated from the item: colour, format band, vertical title. */
export function SpineFace({ item, title, width, height }: FaceProps) {
  const st = spineStyle(item);
  const f = formatOf(item);
  const band = st.band ? Math.max(12, Math.round(height * 0.1)) : 0;
  const font = Math.max(7, Math.min(13, Math.round(width * 0.42)));
  const showText = width >= 8;
  const textLen = height - band - 10;
  const isBook = f === 'hardcover' || f === 'paperback' || f === 'tpb';
  return (
    <View
      style={{
        width,
        height,
        backgroundColor: st.bg,
        borderTopLeftRadius: f === 'paperback' || f === 'issue' ? 1 : 2,
        borderTopRightRadius: f === 'paperback' || f === 'issue' ? 1 : 2,
        borderWidth: st.edge ? 0.5 : 0,
        borderColor: st.edge,
        overflow: 'hidden',
      }}
    >
      {/* Subtle cylindrical shading across the spine. */}
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(1, width * 0.18), backgroundColor: 'rgba(255,255,255,0.10)' }} />
      <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: Math.max(1, width * 0.15), backgroundColor: 'rgba(0,0,0,0.18)' }} />
      {f === 'hardcover' && width >= 10 ? (
        <>
          <View style={{ position: 'absolute', left: 2, right: 2, top: height * 0.07, height: 1, backgroundColor: 'rgba(236,201,120,0.7)' }} />
          <View style={{ position: 'absolute', left: 2, right: 2, bottom: height * 0.07, height: 1, backgroundColor: 'rgba(236,201,120,0.7)' }} />
        </>
      ) : null}
      {st.band ? (
        <View style={{ height: band, backgroundColor: st.band.color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {width >= 12 ? (
            <Text numberOfLines={1} style={{ color: st.band.fg, fontSize: 6, fontWeight: '800', letterSpacing: 0.4, width: band + 20, textAlign: 'center', transform: [{ rotate: '90deg' }] }}>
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
            top: band + 5 + (textLen - width) / 2,
            transform: [{ rotate: '90deg' }],
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 4,
            gap: 6,
          }}
        >
          <Text numberOfLines={1} style={{ flex: 1, color: st.fg, fontSize: font, fontWeight: isBook ? '700' : '600', letterSpacing: 0.2, fontFamily: isBook ? 'Georgia, serif' : undefined }}>
            {title}
          </Text>
          {item.creator && width >= 14 ? (
            <Text numberOfLines={1} style={{ maxWidth: '38%', color: st.fg, opacity: 0.75, fontSize: Math.max(6, font - 3) }}>
              {item.creator}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

interface SpineProps extends FaceProps {
  lifted?: boolean;
  hidden?: boolean;
  onPress: () => void;
}

/** Anything that can report its on-screen rectangle (native view or DOM-backed view). */
export interface Measurable {
  measureInWindow(cb: (x: number, y: number, width: number, height: number) => void): void;
}

/** Pressable spine on the shelf. The ref is used to measure its on-screen position. */
export const Spine = forwardRef<Measurable, SpineProps>(function Spine({ lifted, hidden, onPress, ...face }, ref) {
  return (
    <Pressable
      ref={ref as never}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${face.title}${face.item.creator ? `, ${face.item.creator}` : ''}`}
      style={({ pressed }) => ({
        opacity: hidden ? 0 : 1,
        transform: [{ translateY: lifted || pressed ? -8 : 0 }],
      })}
    >
      <SpineFace {...face} />
    </Pressable>
  );
});
