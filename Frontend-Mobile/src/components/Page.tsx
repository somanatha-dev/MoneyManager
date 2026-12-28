import { useIsFocused, useScrollToTop } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { FlatList, ScrollView, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { initials } from '@/domain/people.js'
import { goBack } from '@/lib/navigate'
import { useApp, type View as ViewName } from '@/state/app'
import { rise } from '@/theme/motion'
import { useColors, useTheme } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import { IconButton } from './buttons'
import { Avatar } from './cards'
import { Message } from './fields'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

/**
 * Keeps the clock and battery readable: a strip of the page colour under them, and text to suit.
 * `over` is true while the coloured header is still behind them.
 */
function TopEdge({ over, paper }: { over: boolean; paper?: boolean }) {
  const { scheme, colors } = useTheme()
  const { insets } = useLayout()
  const { assist } = useApp()
  const focused = useIsFocused()
  // The preview has its own band behind the clock, in the colours of the theme.
  const light = assist ? scheme === 'dark' : over || !(paper || scheme === 'light')
  return (
    <>
      {focused && <StatusBar style={light ? 'light' : 'dark'} animated />}
      {!over && (
        <View
          pointerEvents="none"
          style={[styles.edge, { height: insets.top, backgroundColor: paper ? '#ffffff' : colors.canvas }]}
        />
      )}
    </>
  )
}

/** Says when something could not be read or saved, or that there is no connection. */
export function Warning() {
  const { warning, notice } = useApp()
  if (!warning) return <Message tone="calm">{notice}</Message>
  return <Message>{warning}</Message>
}

type Part = { key: string; side?: 'left' | 'right' | 'both'; node: ReactNode }

/**
 * The cards of a screen, in phone order. A tablet shows them in two columns, each in the same order,
 * with `both` across the full width.
 */
export function Columns({ parts }: { parts: (Part | false | null | undefined)[] }) {
  const { columns } = useLayout()
  const shown = parts.filter((part): part is Part => !!part && !!part.node)
  const draw = (list: Part[], from = 0) =>
    list.map((part, i) => (
      <Animated.View key={part.key} entering={rise(from + i)}>
        {part.node}
      </Animated.View>
    ))
  if (columns === 1) return <>{draw(shown)}</>
  const both = shown.filter((part) => part.side === 'both')
  return (
    <>
      {draw(both)}
      <View style={styles.columns}>
        <View style={styles.column}>
          {draw(
            shown.filter((part) => (part.side || 'left') === 'left'),
            1
          )}
        </View>
        <View style={styles.column}>
          {draw(
            shown.filter((part) => part.side === 'right'),
            1
          )}
        </View>
      </View>
    </>
  )
}

type PageProps = {
  head?: ReactElement
  children?: ReactNode
  /** A coloured header that runs up behind the clock. */
  hero?: ReactElement
  /** A whole screen of its own, white below its coloured header in both themes. */
  paper?: ReactElement
  /** Where the coloured header of `paper` ends. */
  paperTop?: number
  /** Opened over the tabs, so there is no dock to keep clear of. */
  bare?: boolean
  ref?: Ref<ComponentRef<typeof ScrollView>>
}

/** A scrolling screen. Everything on it lines up with the same edges. */
export function Page({ head, children, hero, paper, paperTop = 0, bare, ref }: PageProps) {
  const { canvas } = useColors()
  const { insets, gutter, columns, dockSpace } = useLayout()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const [heroEnd, setHeroEnd] = useState(0)
  const coloured = !!hero || !!paper
  const [over, setOver] = useState(coloured)
  useScrollToTop(scroll)
  useImperativeHandle(ref, () => scroll.current!, [])
  return (
    <View style={[styles.fill, { backgroundColor: canvas }]}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={
          coloured
            ? (event) => setOver(event.nativeEvent.contentOffset.y < (paperTop || heroEnd) - insets.top)
            : undefined
        }
        contentContainerStyle={[
          styles.grow,
          {
            paddingTop: coloured ? 0 : insets.top,
            paddingBottom: paper ? 0 : bare ? Math.max(24, insets.bottom + 12) : dockSpace,
          },
        ]}
      >
        {hero && <View onLayout={(event) => setHeroEnd(event.nativeEvent.layout.height)}>{hero}</View>}
        {paper}
        {!paper && (
          <View
            style={{
              gap: columns === 2 ? 14 : 12,
              paddingLeft: gutter + insets.left,
              paddingRight: gutter + insets.right,
            }}
          >
            {head}
            <Warning />
            {children}
          </View>
        )}
      </ScrollView>
      <TopEdge over={coloured && over} paper={!!paper} />
    </View>
  )
}

type ListPageProps<T> = {
  head: ReactElement
  /** The card above the list, or beside it on a tablet. */
  intro: ReactElement
  /** Lines between the card and the list. */
  note?: ReactNode
  data: T[]
  keyOf: (item: T) => string
  render: (item: T) => ReactElement
  empty: ReactElement
  end?: ReactElement
}

/** A screen with a long list. Only the part of the list near the screen is drawn. */
export function ListPage<T>({ head, intro, note, data, keyOf, render, empty, end }: ListPageProps<T>) {
  const { canvas } = useColors()
  const { insets, gutter, columns, dockSpace } = useLayout()
  const list = useRef<ComponentRef<typeof FlatList<T>>>(null)
  useScrollToTop(list as never)
  const split = columns === 2
  const edges = { paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right }
  const top = (
    <View style={{ gap: 12 }}>
      {head}
      <Warning />
    </View>
  )
  return (
    <View style={[styles.fill, { backgroundColor: canvas }]}>
      {split && <View style={[edges, { paddingTop: insets.top, paddingBottom: 12 }]}>{top}</View>}
      <View style={[styles.fill, split && [styles.columns, edges, { alignItems: 'stretch' }]]}>
        {split && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.fill}
            contentContainerStyle={{ paddingBottom: dockSpace }}
          >
            {intro}
          </ScrollView>
        )}
        <FlatList
          ref={list}
          data={data}
          keyExtractor={keyOf}
          renderItem={({ item }) => render(item)}
          style={styles.fill}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={6}
          windowSize={7}
          contentContainerStyle={[{ gap: 12, paddingBottom: dockSpace }, !split && [edges, { paddingTop: insets.top }]]}
          ListHeaderComponent={
            split && !note ? undefined : (
              <View style={{ gap: 12 }}>
                {!split && top}
                {!split && intro}
                {note}
              </View>
            )
          }
          ListEmptyComponent={empty}
          ListFooterComponent={end}
        />
      </View>
      <TopEdge over={false} />
    </View>
  )
}

export function AskButton({ color, background }: { color?: string; background?: string }) {
  const { ask } = useApp()
  const c = useColors()
  const { narrow } = useLayout()
  if (!ask) return null
  return (
    <Press label="Ask" onPress={() => ask()} style={[styles.ask, { backgroundColor: background || c.card }]}>
      <Icon name="spark" size={19} color={color} />
      {!narrow && (
        <Text kind="button" style={[styles.askText, { color: color || c.ink }]}>
          Ask
        </Text>
      )}
    </Press>
  )
}

/** Hide amounts, and the way to your profile. `color` and `background` suit the coloured headers. */
export function HeadActions({ color, background }: { color?: string; background?: string }) {
  const { prefs, changePrefs, navigate, accounts } = useApp()
  const c = useColors()
  return (
    <>
      <IconButton
        icon={prefs.hidden ? 'eyeOff' : 'eye'}
        label={prefs.hidden ? 'Show amounts' : 'Hide amounts'}
        color={color}
        haptic="select"
        onPress={() => changePrefs({ hidden: !prefs.hidden })}
      />
      <Press label="Your profile" hitSlop={5} onPress={() => navigate('Profile')} style={styles.me}>
        <Avatar
          name={initials(accounts.me.name).charAt(0)}
          size={34}
          color={color}
          background={background || c.navOn}
        />
      </Press>
    </>
  )
}

type HeadProps = {
  title: string
  back?: ViewName
  children?: ReactNode
  /** Leaves out Ask, Hide and Profile, for screens opened from there. */
  plain?: boolean
  color?: string
}

export function PageHead({ title, back, children, plain, color }: HeadProps) {
  const base = useApp().assist ? '/preview' : ''
  // Large tablets have these actions in the bar at the side.
  const { wide } = useLayout()
  return (
    <View style={styles.head}>
      {back && (
        <IconButton
          icon="left"
          label={'Back to ' + back}
          color={color}
          onPress={() => goBack(title, back, base)}
          style={styles.back}
        />
      )}
      <Text
        kind="title"
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.fill, color ? { color } : null]}
      >
        {title}
      </Text>
      {!plain && <AskButton />}
      {children}
      {!plain && !wide && <HeadActions />}
    </View>
  )
}

/** The month being shown. It opens the month picker. */
export function useMonthName() {
  const { month, today } = useApp()
  return new Date(month + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    month: 'long',
    ...(month.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

export function MonthButton() {
  const { open } = useApp()
  const name = useMonthName()
  return (
    <Press label={name + ', change month'} hitSlop={6} onPress={() => open('month')} style={styles.month}>
      <Text kind="label" color="ink">
        {name}
      </Text>
      <Icon name="down" size={17} />
    </Press>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  grow: { flexGrow: 1 },
  edge: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0.94 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  column: { flex: 1, minWidth: 0, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 60, paddingTop: 6, paddingLeft: 10 },
  back: { marginLeft: -14 },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 22,
  },
  askText: { fontSize: 15 },
  month: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36 },
  me: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
