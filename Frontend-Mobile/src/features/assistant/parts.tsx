import type { ReactNode } from 'react'
import { StyleSheet, Text as NativeText, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { Button, IconButton, TextButton } from '@/components/buttons'
import { Insight, Pair, Tile } from '@/components/cards'
import { AmountInput, Field, type InputProps } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import type { Parts } from '@/domain/evidence.js'
import { money } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { InsetColors, useColors, useTheme } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'

// Pieces that the assistant is made of.

/** Words with amounts in between. The amounts are covered like all others. */
export function Say({ parts, ...style }: { parts?: Parts } & Omit<Parameters<typeof Text>[0], 'children'>) {
  const { fmt } = useApp()
  return (
    <Text {...style}>
      {parts?.map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : (
          <NativeText key={i} style={styles.strong}>
            {fmt(part.money, part.sign)}
          </NativeText>
        )
      )}
    </Text>
  )
}

export function Amount({ label, ...props }: InputProps) {
  return (
    <Field label={label} style={styles.fill}>
      <AmountInput label={label} {...props} />
    </Field>
  )
}

export function Figure({ label, value }: { label: string; value?: number | null }) {
  return <Pair name={label} value={value == null ? 'Not set' : money(value)} />
}

/** One entry or bill of a proposal, with a way to leave it out. */
export function Box({ title, remove, children }: { title?: string; remove?: () => void; children: ReactNode }) {
  const { raised } = useColors()
  return (
    <View style={[styles.box, { backgroundColor: raised }]}>
      <InsetColors>
        {title && (
          <View style={styles.boxHead}>
            <Text kind="headingSmall" accessibilityRole="header" style={styles.fill}>
              {title}
            </Text>
            {remove && (
              <TextButton label={'Remove ' + title} onPress={remove}>
                Remove
              </TextButton>
            )}
          </View>
        )}
        {children}
      </InsetColors>
    </View>
  )
}

/** The one figure a proposal is about. */
export function Highlight({ above, children, below }: { above?: string; children: string; below?: string }) {
  const { accentSoft } = useColors()
  return (
    <View style={[styles.highlight, { backgroundColor: accentSoft }]}>
      {above && (
        <Text kind="sub" color="ink">
          {above}
        </Text>
      )}
      <Text style={display(24, -0.025)}>{children}</Text>
      {below && (
        <Text kind="sub" color="ink">
          {below}
        </Text>
      )}
    </View>
  )
}

type Example = { title: string; onPress: () => void }

export function Examples({ list, icon = 'arrow', onPage }: { list: Example[]; icon?: string; onPage?: boolean }) {
  const c = useColors()
  return (
    <View style={{ gap: 6 }}>
      {list.map(({ title, onPress }) => (
        <Press
          key={title}
          label={title}
          haptic="select"
          shrink={0.98}
          onPress={onPress}
          style={[styles.example, { backgroundColor: onPage ? c.card : c.raised }]}
        >
          <Text style={styles.fill}>{title}</Text>
          <Icon name={icon} size={17} color={c.accentText} />
        </Press>
      ))}
    </View>
  )
}

type Bar = { name: string; amount: string; size: number; less?: boolean; onPress?: () => void }

/** A bar for each figure. A tap shows the entries behind it. */
export function Bars({ title, list }: { title: string; list: Bar[] }) {
  const c = useColors()
  const most = Math.max(1, ...list.map(({ size }) => size))
  return (
    <View style={{ marginTop: 14 }}>
      <Text kind="headingSmall" accessibilityRole="header">
        {title}
      </Text>
      {list.map(({ name, amount, size, less, onPress }) => (
        <Press
          key={name}
          shrink={1}
          label={name + ', ' + amount}
          disabled={!onPress}
          onPress={onPress}
          style={styles.bars}
        >
          <Text kind="sub" color="ink" numberOfLines={1} style={{ width: '30%' }}>
            {name}
          </Text>
          <View style={[styles.track, { backgroundColor: c.raised }]}>
            <View
              style={[styles.bar, { width: `${(size * 100) / most}%`, backgroundColor: less ? c.good : c.barOver }]}
            />
          </View>
          <Text kind="amount" style={styles.barAmount}>
            {amount}
          </Text>
        </Press>
      ))}
    </View>
  )
}

type RemarkProps = {
  icon?: string
  children: ReactNode
  action: string
  onPress: () => void
  dismiss: () => void
}

/** Something worth pointing out, with a way to look closer and one to send it away. */
export function Remark({ icon = 'spark', children, action, onPress, dismiss }: RemarkProps) {
  return (
    <Insight
      icon={icon}
      end={
        <IconButton icon="close" size={18} label="Dismiss suggestion" style={{ marginRight: -10 }} onPress={dismiss} />
      }
    >
      {children}
      <TextButton onPress={onPress}>{action}</TextButton>
    </Insight>
  )
}

type CoverProps = {
  icon: string
  title: string
  text: string
  action: string
  onPress: () => void
  leave: string
  onLeave: () => void
  /** Lies over a screen instead of being one. */
  over?: boolean
}

/** Stands in for something that cannot be shown now, and says why. */
export function Cover({ icon, title, text, action, onPress, leave, onLeave, over }: CoverProps) {
  const { scheme, colors } = useTheme()
  return (
    <View style={[over ? StyleSheet.absoluteFill : styles.page, styles.cover, { backgroundColor: colors.canvas }]}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Tile icon={icon} size={56} iconSize={24} round />
      <Text kind="headline" center accessibilityRole="header">
        {title}
      </Text>
      <Text color="muted" center>
        {text}
      </Text>
      <Button tone="primary" size="large" onPress={onPress} style={styles.show}>
        {action}
      </Button>
      <TextButton onPress={onLeave} style={{ alignSelf: 'center' }}>
        {leave}
      </TextButton>
    </View>
  )
}

export type ToolButtonProps = {
  children: string
  onPress: () => void
  /** Only its icon, for a header. */ small?: boolean
}

/** Opens something the assistant can do on a screen of its own. */
export function ToolButton({ children, onPress, small }: ToolButtonProps) {
  if (small) return <IconButton filled icon="spark" label={children} onPress={onPress} />
  return (
    <TextButton icon="spark" onPress={onPress}>
      {children}
    </TextButton>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { flex: 1 },
  strong: { fontFamily: fonts.strong },
  box: { gap: 14, padding: 16, borderRadius: 24 },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  highlight: { gap: 4, padding: 16, borderRadius: 24 },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 22,
  },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  barAmount: { minWidth: 80, textAlign: 'right', fontSize: 16 },
  track: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  bar: { height: 10, minWidth: 4, borderRadius: 5 },
  cover: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  show: { width: '100%', maxWidth: 320, marginTop: 8 },
})
