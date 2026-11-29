import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, PressableProps, ScrollView, StyleProp, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle } from 'react-native';
import { radius, space, type, useStyles, useTheme, webOnly } from '@/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 20, color }: { name: IconName | string; size?: number; color?: string }) {
  const p = useTheme();
  return <Ionicons name={name as IconName} size={size} color={color ?? p.text} />;
}

export function Section({ title, action, children, style }: { title: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles((p) => ({
    wrap: { marginTop: space(6) } as ViewStyle,
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space(4), marginBottom: space(3) } as ViewStyle,
    title: { ...type.heading, color: p.text } as TextStyle,
  }));
  return (
    <View style={[s.wrap, style]}>
      <View style={s.head}>
        <Text style={s.title}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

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
  const bg = { primary: p.accent, secondary: p.surfaceAlt, ghost: 'transparent', danger: 'transparent' }[variant];
  const fg = { primary: p.onAccent, secondary: p.text, ghost: p.accent, danger: p.danger }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.md,
          paddingVertical: small ? space(2) : space(3.5),
          paddingHorizontal: small ? space(3) : space(5),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space(2),
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          borderWidth: variant === 'danger' ? 1 : 0,
          borderColor: p.danger,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={{ ...(small ? type.label : { ...type.body, fontWeight: '700' }), color: fg }}>{label}</Text>
    </Pressable>
  );
}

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
        paddingVertical: space(2),
        borderRadius: radius.pill,
        backgroundColor: active ? p.text : p.surfaceAlt,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {color ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} /> : null}
      {icon ? <Ionicons name={icon as IconName} size={14} color={active ? p.bg : p.textMuted} /> : null}
      <Text style={{ ...type.label, color: active ? p.bg : p.text }}>{label}</Text>
      {count != null ? <Text style={{ ...type.caption, color: active ? p.bg : p.textFaint }}>{count}</Text> : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2), paddingHorizontal: space(4) }}>
      {children}
    </ScrollView>
  );
}

/** Equal-width segmented control. */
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
    <View style={{ flexDirection: 'row', backgroundColor: p.surfaceAlt, borderRadius: radius.md, padding: 3, gap: 3 }}>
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
              paddingVertical: space(2.5),
              borderRadius: radius.sm + 2,
              alignItems: 'center',
              backgroundColor: active ? p.surface : 'transparent',
              ...(active ? { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 } : {}),
            }}
          >
            <Text numberOfLines={1} style={{ ...type.label, color: active ? c ?? p.text : p.textMuted }}>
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
    <View style={{ height, borderRadius: height, backgroundColor: p.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, backgroundColor: color ?? p.accent, borderRadius: height }} />
    </View>
  );
}

export function Stars({ value, onChange, size = 28 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  const p = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space(1.5) }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          disabled={!onChange}
          onPress={() => onChange?.(value === n ? undefined : n)}
          accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          hitSlop={4}
        >
          <Ionicons name={(value ?? 0) >= n ? 'star' : 'star-outline'} size={size} color={(value ?? 0) >= n ? p.warning : p.textFaint} />
        </Pressable>
      ))}
    </View>
  );
}

export function Input(props: TextInputProps & { icon?: IconName; right?: ReactNode }) {
  const p = useTheme();
  const { icon, right, style, ...rest } = props;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(2),
        backgroundColor: p.surfaceAlt,
        borderRadius: radius.md,
        paddingHorizontal: space(3.5),
      }}
    >
      {icon ? <Ionicons name={icon} size={18} color={p.textFaint} /> : null}
      <TextInput
        placeholderTextColor={p.textFaint}
        style={[{ flex: 1, paddingVertical: space(3.5), color: p.text, ...type.body }, webOnly({ outlineStyle: 'none' } as object), style]}
        {...rest}
      />
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: PressableProps['onPress'] }) {
  const p = useTheme();
  const base: ViewStyle = { backgroundColor: p.surface, borderRadius: radius.lg, padding: space(4), borderWidth: 1, borderColor: p.border };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  const p = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: space(8), paddingVertical: space(10), gap: space(3) }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={28} color={p.accent} />
      </View>
      <Text style={{ ...type.heading, color: p.text, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ ...type.body, color: p.textMuted, textAlign: 'center', lineHeight: 21 }}>{body}</Text> : null}
      {action}
    </View>
  );
}

export function ListRow({ icon, label, value, onPress, danger }: { icon: IconName; label: string; value?: string; onPress?: () => void; danger?: boolean }) {
  const p = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3.5), opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 32, height: 32, borderRadius: radius.sm, backgroundColor: danger ? p.danger + '22' : p.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={17} color={danger ? p.danger : p.accent} />
      </View>
      <Text style={{ ...type.body, flex: 1, color: danger ? p.danger : p.text }}>{label}</Text>
      {value ? <Text style={{ ...type.label, color: p.textMuted }}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={p.textFaint} /> : null}
    </Pressable>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const p = useTheme();
  return <Text style={[{ ...type.body, color: p.textMuted, lineHeight: 21 }, style]}>{children}</Text>;
}
