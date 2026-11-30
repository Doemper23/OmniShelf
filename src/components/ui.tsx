import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, PressableProps, ScrollView, StyleProp, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { hairline, radius, space, type, useTheme, webOnly } from '@/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 20, color }: { name: IconName | string; size?: number; color?: string }) {
  const p = useTheme();
  return <Ionicons name={name as IconName} size={size} color={color ?? p.text} />;
}

/** Section with a large, quiet heading. Structure comes from type and whitespace, not boxes. */
export function Section({ title, action, children, style }: { title: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = useTheme();
  return (
    <View style={[{ marginTop: space(8) }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: space(5), marginBottom: space(3) }}>
        <Text style={{ ...type.heading, fontSize: 19, color: p.text }}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  small,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const p = useTheme();
  const bg = { primary: p.ink, accent: p.accent, secondary: 'transparent', ghost: 'transparent', danger: 'transparent' }[variant];
  const fg = { primary: p.onInk, accent: p.onAccent, secondary: p.text, ghost: p.accent, danger: p.danger }[variant];
  const outline = variant === 'secondary' ? p.borderStrong : variant === 'danger' ? p.danger + '55' : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.pill,
          paddingVertical: small ? space(2) : space(3.5),
          paddingHorizontal: small ? space(3.5) : space(5),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space(2),
          opacity: disabled ? 0.4 : 1,
          borderWidth: hairline * 2,
          borderColor: outline,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={small ? 15 : 17} color={fg} /> : null}
      <Text numberOfLines={1} style={{ ...type.label, fontSize: small ? 13 : 15, color: fg }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Filter chip: outlined when off, filled ink when on. */
export function Chip({
  label,
  active,
  onPress,
  color,
  icon,
  count,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: string;
  count?: number;
}) {
  const p = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(1.5),
        paddingHorizontal: space(3.5),
        height: 34,
        borderRadius: radius.pill,
        backgroundColor: active ? p.ink : 'transparent',
        borderWidth: hairline * 2,
        borderColor: active ? p.ink : p.border,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      {color ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} /> : null}
      {icon ? <Ionicons name={icon as IconName} size={14} color={active ? p.onInk : p.textMuted} /> : null}
      <Text style={{ ...type.label, color: active ? p.onInk : p.text }}>{label}</Text>
      {count != null ? <Text style={{ ...type.caption, color: active ? p.onInk : p.textFaint, opacity: active ? 0.7 : 1 }}>{count}</Text> : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2), paddingHorizontal: space(5) }}>
      {children}
    </ScrollView>
  );
}

/** Underline-style tabs: quieter than a filled segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  colors,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  colors?: Partial<Record<T, string>>;
}) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: p.surfaceAlt, borderRadius: radius.pill, padding: 3 }}>
      {options.map((o) => {
        const active = o.value === value;
        const c = colors?.[o.value];
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              height: 34,
              borderRadius: radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 6,
              backgroundColor: active ? p.surface : 'transparent',
              ...(active ? { shadowColor: '#000', shadowOpacity: p.scheme === 'light' ? 0.08 : 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 1 }, elevation: 1 } : {}),
            }}
          >
            {active && c ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} /> : null}
            <Text numberOfLines={1} style={{ ...type.label, color: active ? p.text : p.textMuted }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgressBar({ value, color, height = 4 }: { value: number; color?: string; height?: number }) {
  const p = useTheme();
  return (
    <View style={{ height, borderRadius: height, backgroundColor: p.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, backgroundColor: color ?? p.ink, borderRadius: height }} />
    </View>
  );
}

export function Stars({ value, onChange, size = 26 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space(2) }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} disabled={!onChange} onPress={() => onChange?.(value === n ? undefined : n)} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} hitSlop={4}>
          <Ionicons name={(value ?? 0) >= n ? 'star' : 'star-outline'} size={size} color={(value ?? 0) >= n ? p.ink : p.textFaint} />
        </Pressable>
      ))}
    </View>
  );
}

export function Input(props: TextInputProps & { icon?: IconName; right?: ReactNode }) {
  const p = useTheme();
  const { icon, right, style, ...rest } = props;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2.5), backgroundColor: p.surfaceAlt, borderRadius: radius.md, paddingHorizontal: space(4), height: 48 }}>
      {icon ? <Ionicons name={icon} size={18} color={p.textFaint} /> : null}
      <TextInput
        placeholderTextColor={p.textFaint}
        style={[{ flex: 1, height: '100%', color: p.text, ...type.body }, webOnly({ outlineStyle: 'none' } as object), style]}
        {...rest}
      />
      {right}
    </View>
  );
}

/** Content group: hairline outline, no shadow. */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: PressableProps['onPress'] }) {
  const p = useTheme();
  const base: ViewStyle = { backgroundColor: p.surface, borderRadius: radius.lg, padding: space(4), borderWidth: hairline * 2, borderColor: p.border };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, { transform: [{ scale: pressed ? 0.985 : 1 }] }, style]}>
      {children}
    </Pressable>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  const p = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: space(10), paddingVertical: space(14), gap: space(3) }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: hairline * 2, borderColor: p.border, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={p.text} />
      </View>
      <Text style={{ ...type.heading, color: p.text, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ ...type.body, color: p.textMuted, textAlign: 'center', lineHeight: 22 }}>{body}</Text> : null}
      {action ? <View style={{ marginTop: space(2) }}>{action}</View> : null}
    </View>
  );
}

/** Settings-style row separated by hairlines. */
export function ListRow({ icon, label, value, onPress, danger, last }: { icon: IconName; label: string; value?: string; onPress?: () => void; danger?: boolean; last?: boolean }) {
  const p = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(3.5),
        paddingVertical: space(4),
        borderBottomWidth: last ? 0 : hairline,
        borderBottomColor: p.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={danger ? p.danger : p.text} />
      <Text style={{ ...type.body, flex: 1, color: danger ? p.danger : p.text }}>{label}</Text>
      {value ? <Text style={{ ...type.body, color: p.textMuted }}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={p.textFaint} /> : null}
    </Pressable>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const p = useTheme();
  return <Text style={[{ ...type.body, color: p.textMuted, lineHeight: 22 }, style]}>{children}</Text>;
}

/** Small uppercase label above a group. */
export function Overline({ children, style }: { children: ReactNode; style?: object }) {
  const p = useTheme();
  return <Text style={[{ ...type.overline, color: p.textFaint }, style]}>{children}</Text>;
}
