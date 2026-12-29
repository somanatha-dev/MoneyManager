import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { label } from '@/domain/model.js'
import { palette } from '@/theme/palette'
import type { Point } from '@/theme/turn'
import { createStyles, PaperColors, StandoutColors, useColors, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { Backdrop } from './Backdrop'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

type Box = { children?: ReactNode; style?: StyleProp<ViewStyle> }

export function Card({ children, style }: Box) {
  const styles = useStyles()
  return <View style={[styles.card, style]}>{children}</View>
}

function StarCard({ children, style, joined }: Box & { joined: boolean }) {
  const styles = useStyles()
  const { scheme, colors } = useTheme()
  const backdrop = colors === palette[scheme].standout ? palette[scheme].standoutBackdrop : null
  return (
    <View style={[styles.card, styles.star, joined && styles.joined, style]}>
      {backdrop && (
        <View style={styles.clip} pointerEvents="none">
          <Backdrop colours={backdrop} />
        </View>
      )}
      {children}
    </View>
  )
}

/**
 * The one card on a screen that stands out from its ground, with the button strip on its edge.
 * `flip` always takes the opposite colours. `paper` stays white beside the navy hero in light mode.
 */
export function Standout({
  ground = 'flip',
  children,
  strip,
  style,
  cardStyle,
}: Box & { ground?: 'flip' | 'paper'; strip?: ReactNode; cardStyle?: StyleProp<ViewStyle> }) {
  const Ground = ground === 'paper' ? PaperColors : StandoutColors
  return (
    <View style={style}>
      <Ground>
        <StarCard joined={!!strip} style={cardStyle}>
          {children}
        </StarCard>
        {strip}
      </Ground>
    </View>
  )
}

type StripButton = {
  key?: string
  title: string
  /** A second, quieter line. */
  text?: string
  icon?: string
  picture?: ReactNode
  label?: string
  on?: boolean
  disabled?: boolean
  onPress: (at: Point) => void
}

/** Up to four buttons cut into the bottom edge of a standout card. */
export function Strip({ buttons, label: name, tall }: { buttons: StripButton[]; label: string; tall?: boolean }) {
  const styles = useStyles()
  const { strip } = useColors()
  const last = buttons.length - 1
  return (
    <View style={styles.strip} accessibilityLabel={name} accessibilityRole="toolbar">
      {buttons.map((button, i) => {
        const ink = button.on ? strip.onInk : button.disabled ? strip.muted : strip.ink
        return (
          <Press
            key={button.key || button.title}
            label={button.label || [button.title, button.text].filter(Boolean).join(', ')}
            selected={button.on}
            disabled={button.disabled}
            haptic="select"
            onPress={button.onPress}
            style={[
              styles.stripButton,
              tall && styles.stripTall,
              { backgroundColor: button.on ? strip.on : strip.button },
              i === 0 && styles.stripStart,
              i === last && styles.stripEnd,
            ]}
          >
            {button.picture}
            {button.icon && <Icon name={button.icon} size={20} color={ink} />}
            <Text
              kind="button"
              maxFontSizeMultiplier={1}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[styles.stripText, tall && styles.stripTallText, { color: ink }]}
            >
              {button.title}
            </Text>
            {button.text && (
              <Text kind="small" tight numberOfLines={1} style={{ color: button.on ? strip.onInk : strip.muted }}>
                {button.text}
              </Text>
            )}
          </Press>
        )
      })}
    </View>
  )
}

export function CardHead({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={shapes.head}>
      <View style={shapes.fill}>
        <Text kind="heading" accessibilityRole="header">
          {title}
        </Text>
        {text && <Text kind="sub">{text}</Text>}
      </View>
      {children}
    </View>
  )
}

export function Between({ children, style }: Box) {
  return <View style={[shapes.between, style]}>{children}</View>
}

export function DayStamp({ day, warn, color }: { day: string; warn?: boolean; color?: string }) {
  const c = useColors()
  const ink = color || (warn ? c.warn : c.ink)
  return (
    <View style={shapes.stamp}>
      <Text style={[shapes.stampDay, { color: ink }]}>{Number(day.slice(-2))}</Text>
      <Text kind="small" style={{ color: color || (warn ? c.warn : c.muted) }}>
        {label(day, { weekday: 'short' })}
      </Text>
    </View>
  )
}

/** Payday stands out in any list of dates. */
export function Payday({ day, title, text, amount }: { day: string; title: string; text?: string; amount: string }) {
  const c = useColors()
  return (
    <View style={[shapes.payday, { backgroundColor: c.goodSoft }]}>
      <DayStamp day={day} color={c.good} />
      <View style={shapes.fill}>
        <Text kind="name" color="good">
          {title}
        </Text>
        {text && (
          <Text kind="sub" color="good">
            {text}
          </Text>
        )}
      </View>
      <Text kind="amount" color="good">
        {amount}
      </Text>
    </View>
  )
}

export type TileTone = 'plain' | 'accent' | 'bill' | 'good' | 'warn' | (string & {})

/** The rounded square behind an icon. `tone` is a state, or `tint-` and a category colour. */
export function Tile({
  icon,
  tone = 'plain',
  size = 42,
  iconSize = 20,
  weight,
  round,
  style,
}: {
  icon: string
  tone?: TileTone
  size?: number
  iconSize?: number
  weight?: number
  round?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const c = useColors()
  const tint = tone.startsWith('tint-') ? c.tints[tone.slice(5) as keyof typeof c.tints] : null
  const [background, ink] = tint
    ? [tint.soft, tint.ink]
    : ((
        {
          plain: [c.raised, c.ink],
          accent: [c.accentSoft, c.accentText],
          bill: [c.billSoft, c.bill],
          good: [c.goodSoft, c.good],
          warn: [c.warnSoft, c.warn],
        } as Record<string, string[]>
      )[tone] ?? [c.raised, c.ink])
  return (
    <View
      style={[
        shapes.tile,
        { width: size, height: size, borderRadius: round ? size / 2 : size * 0.357, backgroundColor: background },
        style,
      ]}
    >
      <Icon name={icon} size={iconSize} weight={weight} color={ink} />
    </View>
  )
}

type RowProps = {
  lead?: ReactNode
  title: string
  text?: string | false | null
  /** Shown on the right, as an amount. */
  amount?: string
  amountColor?: 'good' | 'danger' | 'ink'
  /** Anything else on the right. */
  end?: ReactNode
  arrow?: boolean
  first?: boolean
  label?: string
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}

/** An icon or date, two lines of text, then an amount or an action. A line parts it from the one above. */
export function RowItem({
  lead,
  title,
  text,
  amount,
  amountColor = 'ink',
  end,
  arrow,
  first,
  label: name,
  onPress,
  style,
}: RowProps) {
  const styles = useStyles()
  const { muted } = useColors()
  const shape = [styles.row, !first && styles.rowLine, style]
  const content = (
    <>
      {lead}
      <View style={shapes.fill}>
        <Text kind="name">{title}</Text>
        {text ? <Text kind="sub">{text}</Text> : null}
      </View>
      {amount != null && (
        <Text kind="amount" color={amountColor}>
          {amount}
        </Text>
      )}
      {arrow && <Icon name="right" size={20} color={muted} />}
    </>
  )
  if (!onPress)
    return (
      <View style={shape}>
        {content}
        {end}
      </View>
    )
  const press = { shrink: 1, onPress, label: name || [title, text, amount].filter(Boolean).join(', ') }
  if (!end)
    return (
      <Press {...press} style={shape}>
        {content}
      </Press>
    )
  // The buttons at the end stay outside, so screen readers can reach them too.
  return (
    <View style={shape}>
      <Press {...press} style={shapes.rowMain}>
        {content}
      </Press>
      {end}
    </View>
  )
}

export function Tag({ children, tone, icon }: { children: string; tone?: 'good' | 'accent'; icon?: string }) {
  const c = useColors()
  const [background, ink] =
    tone === 'good' ? [c.goodSoft, c.good] : tone === 'accent' ? [c.accentSoft, c.accentText] : [c.raised, c.muted]
  return (
    <View style={[shapes.tag, { backgroundColor: background }]}>
      {icon && <Icon name={icon} size={15} weight={2} color={ink} />}
      <Text kind="small" style={{ color: ink, fontFamily: fonts.strong }}>
        {children}
      </Text>
    </View>
  )
}

/** A name and its value on one line. */
export function Pair({
  name,
  value,
  below,
  onPress,
  total,
}: {
  name: string
  value: string
  /** How the value was worked out. */
  below?: ReactNode
  onPress?: () => void
  total?: boolean
}) {
  const c = useColors()
  const shape = [shapes.pair, total && { marginTop: 4, borderTopWidth: 2, borderColor: c.ink }]
  const content = (
    <>
      <View style={shapes.fill}>
        <Text style={[{ color: total ? c.ink : c.muted }, total && { fontFamily: fonts.strong }]}>{name}</Text>
        {below}
      </View>
      <Text kind="amount">{value}</Text>
      {onPress && <Icon name="right" size={17} />}
    </>
  )
  if (!onPress) return <View style={shape}>{content}</View>
  return (
    <Press shrink={1} label={name + ', ' + value} onPress={onPress} style={shape}>
      {content}
    </Press>
  )
}

export function Empty({ children, icon = 'wallet', action }: { children?: string; icon?: string; action?: ReactNode }) {
  return (
    <View style={shapes.empty}>
      <Tile icon={icon} />
      {children && (
        <Text color="muted" center>
          {children}
        </Text>
      )}
      {action}
    </View>
  )
}

export function Note({ children, icon, color }: { children: string; icon: string; color?: 'good' }) {
  const c = useColors()
  const ink = color ? c[color] : c.muted
  return (
    <View style={shapes.note}>
      <Icon name={icon} size={color ? 18 : 15} weight={color ? 2.2 : 1.75} color={ink} />
      <Text kind="small" style={{ color: ink, flexShrink: 1 }}>
        {children}
      </Text>
    </View>
  )
}

/** A short observation with one action. */
export function Insight({ icon = 'spark', children, end }: { icon?: string; children: ReactNode; end?: ReactNode }) {
  const c = useColors()
  return (
    <View style={[shapes.insight, { backgroundColor: c.raised }]}>
      <Icon name={icon} color={c.accentText} />
      <View style={shapes.fill}>
        {typeof children === 'string' ? (
          <Text kind="sub" color="ink">
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
      {end}
    </View>
  )
}

export function Avatar({
  name,
  tint,
  off,
  size = 44,
  color,
  background,
}: {
  name: string
  tint?: string
  off?: boolean
  size?: number
  color?: string
  background?: string
}) {
  const c = useColors()
  const look = c.tints[tint as keyof typeof c.tints] || { soft: c.navOn, ink: c.accentText }
  return (
    <View
      style={[
        shapes.tile,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background || (off ? c.raisedMore : look.soft),
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1}
        style={{
          color: color || (off ? c.muted : look.ink),
          fontFamily: fonts.strong,
          fontSize: size * 0.4,
          lineHeight: size * 0.52,
        }}
      >
        {name}
      </Text>
    </View>
  )
}

const shapes = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minWidth: 0 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 34,
    marginBottom: 6,
  },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  stamp: { width: 42, alignItems: 'center' },
  stampDay: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 25,
    letterSpacing: -0.66,
    fontVariant: ['tabular-nums'],
  },
  payday: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 66,
    marginTop: 4,
    paddingVertical: 10,
    paddingRight: 16,
    borderRadius: 20,
  },
  tile: { alignItems: 'center', justifyContent: 'center' },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 26, paddingHorizontal: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  insight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
})
const useStyles = createStyles((c) => ({
  card: {
    padding: 18,
    paddingVertical: 20,
    borderRadius: 30,
    backgroundColor: c.card,
    boxShadow: `inset 0 0 0 1px ${c.edge}`,
  },
  star: { boxShadow: '0 24px 44px -30px #02143a99' },
  clip: { ...StyleSheet.absoluteFill, borderRadius: 30, overflow: 'hidden' },
  joined: { paddingBottom: 54 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, paddingVertical: 9 },
  rowLine: { borderTopWidth: 1, borderColor: c.line },
  strip: {
    flexDirection: 'row',
    gap: 4,
    marginTop: -31,
    marginHorizontal: 14,
    padding: 5,
    borderRadius: 28,
    backgroundColor: c.strip.ground,
  },
  stripButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingVertical: 4,
    paddingHorizontal: 3,
    borderRadius: 6,
  },
  stripTall: { minHeight: 68, gap: 5, paddingVertical: 6 },
  stripStart: { borderTopLeftRadius: 23, borderBottomLeftRadius: 23 },
  stripEnd: { borderTopRightRadius: 23, borderBottomRightRadius: 23 },
  stripText: { fontSize: 15, lineHeight: 19 },
  stripTallText: { fontSize: 13.6, lineHeight: 17 },
}))
