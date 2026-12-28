import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useColors } from '@/theme/ThemeProvider'
import { Icon } from './Icon'
import { Press, type PressProps } from './Press'
import { Text } from './Text'

type Tone = 'plain' | 'primary' | 'soft' | 'danger' | 'outline'
type ButtonProps = Omit<PressProps, 'children'> & {
  children: string
  tone?: Tone
  size?: 'small' | 'normal' | 'large'
  icon?: string
  /** Shares a row equally with the buttons beside it. */
  grow?: boolean
  color?: string
}

export function Button({
  children,
  tone = 'plain',
  size = 'normal',
  icon,
  grow,
  color,
  style,
  disabled,
  ...props
}: ButtonProps) {
  const c = useColors()
  const [background, ink] = {
    plain: [c.raised, c.ink],
    primary: [c.action, c.onAction],
    soft: [c.accentSoft, c.accentText],
    danger: [c.dangerSoft, c.danger],
    outline: ['transparent', c.ink],
  }[tone]
  const text = color || ink
  return (
    <Press
      label={children}
      haptic={tone === 'primary' ? 'tap' : undefined}
      disabled={disabled}
      style={[
        styles.button,
        styles[size],
        { backgroundColor: background },
        tone === 'outline' && { borderWidth: 1.5, borderColor: text },
        grow && styles.grow,
        disabled && styles.off,
        style,
      ]}
      {...props}
    >
      {icon && <Icon name={icon} size={19} weight={2} color={text} />}
      <Text kind="button" numberOfLines={1} style={[{ color: text }, size === 'large' && styles.largeText]}>
        {children}
      </Text>
    </Press>
  )
}

/** Buttons side by side, sharing the width. */
export function Buttons({ children }: { children: ReactNode }) {
  return <View style={styles.buttons}>{children}</View>
}

type LinkProps = Omit<PressProps, 'children'> & { children: string; icon?: string; after?: string; color?: string }

/** A button that looks like a link. */
export function TextButton({ children, icon, after, color, style, ...props }: LinkProps) {
  const { accentText } = useColors()
  const ink = color || accentText
  return (
    <Press label={children} hitSlop={6} style={[styles.link, style]} {...props}>
      {icon && <Icon name={icon} size={18} color={ink} />}
      <Text kind="button" style={{ color: ink }}>
        {children}
      </Text>
      {after && <Icon name={after} size={17} color={ink} />}
    </Press>
  )
}

/** Text buttons in a row, wrapping where there is no room. */
export function Links({ children }: { children: ReactNode }) {
  return <View style={styles.links}>{children}</View>
}

type IconButtonProps = Omit<PressProps, 'children'> & {
  icon: string
  label: string
  size?: number
  filled?: boolean
  color?: string
  background?: string
}

export function IconButton({
  icon,
  label,
  size = 21,
  filled,
  color,
  background,
  style,
  disabled,
  ...props
}: IconButtonProps) {
  const c = useColors()
  return (
    <Press
      label={label}
      disabled={disabled}
      style={[
        styles.icon,
        { backgroundColor: background || (filled ? c.raised : undefined) },
        disabled && styles.off,
        style,
      ]}
      {...props}
    >
      <Icon name={icon} size={size} color={color} />
    </Press>
  )
}

type ChipProps = Omit<PressProps, 'children'> & {
  children: string
  icon?: string
  after?: string
  on?: boolean
  color?: string
}

export function Chip({ children, icon, after, on, color, style, ...props }: ChipProps) {
  const c = useColors()
  const ink = on ? c.onSelect : color || c.ink
  return (
    <Press
      label={children}
      selected={on}
      haptic="select"
      style={[styles.chip, { backgroundColor: on ? c.select : c.raised }, style]}
      {...props}
    >
      {icon && <Icon name={icon} size={18} color={ink} />}
      <Text kind="label" style={[{ color: ink }, styles.chipText]}>
        {children}
      </Text>
      {after && <Icon name={after} size={15} color={ink} />}
    </Press>
  )
}

export function Chips({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.chips, style]}>{children}</View>
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 26,
  },
  small: { minHeight: 44, paddingHorizontal: 14 },
  normal: { minHeight: 50, paddingHorizontal: 18 },
  large: { minHeight: 56, paddingHorizontal: 22, borderRadius: 28 },
  largeText: { fontSize: 17, lineHeight: 22 },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  off: { opacity: 0.45 },
  buttons: { flexDirection: 'row', gap: 8 },
  link: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 40 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 22,
  },
  chipText: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
