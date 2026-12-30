import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react'
import { BackHandler, Pressable, StyleSheet, View } from 'react-native'
import { GestureDetector, ScrollView, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useKeyboard } from '@/lib/useKeyboard'
import { lock } from '@/state/lock'
import { ease, spring } from '@/theme/motion'
import { createStyles, HeroColors, useTheme } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import { Backdrop } from './Backdrop'
import { IconButton } from './buttons'
import { isTooSoon, OpenedAt } from './Press'
import { Text } from './Text'

type Slot = {
  /** Opened from another sheet, so it goes back instead of closing. */
  back: boolean
  /** Another sheet is open on top of it. */
  covered: boolean
  /** Its exit is playing. */
  leaving: boolean
  dismiss: () => void
  gone: () => void
}
export const SheetSlot = createContext<Slot>({
  back: false,
  covered: false,
  leaving: false,
  dismiss: () => {},
  gone: () => {},
})
export const useSlot = () => use(SheetSlot)

/** Lets a field ask its sheet to keep it in view above the keyboard. */
type Measured = RefObject<ComponentRef<typeof View> | null>
const ShowField = createContext<(field: Measured) => void>(() => {})
export const useShowField = () => use(ShowField)

type SheetProps = {
  title: string
  children: ReactNode
  /** Replaces the title row. */
  header?: ReactNode
  /** Stays in view between the title and the scrolling part, such as a search field. */
  top?: ReactNode
  /** Stays in view below the scrolling part. */
  footer?: ReactNode
  /** The keyboard slides over the footer. Without it, the footer moves up with the keyboard. */
  footerStays?: boolean
  /** Stands to the right of everything else, for wide screens. */
  side?: ReactNode
  wide?: boolean
  /** Fills the height, for screens that lay themselves out. */
  tall?: boolean
  /** For lists that scroll by themselves. */
  still?: boolean
  /** Wears the colours of the page header. */
  hero?: boolean
}

/** Rises from the bottom of a phone, and opens in the centre of a tablet. */
export function Sheet({ hero, ...props }: SheetProps) {
  if (!hero) return <Panel {...props} />
  return (
    <HeroColors>
      <Panel {...props} hero />
    </HeroColors>
  )
}

const timing = { open: 320, openCentred: 220, close: 200 }
const highestCentred = 860

/**
 * What the keyboard does to a sheet of this size: it moves up as far as there is room, and only what is
 * still covered after that is taken from its scrolling part. Nothing else on it moves. With little height
 * left, as on a phone on its side, the footer stays under the keyboard and leaves its place to the field.
 */
function useRoom(covered: number, size: number, spare: number, centred: boolean) {
  const { height, insets } = useLayout()
  const highest = height - insets.top - (centred ? 48 : 12)
  const most = centred ? Math.min(highest, highestCentred) : highest
  const free = centred ? Math.max(0, (height - insets.top - 24 - size) / 2) : 0
  const kept = centred ? 8 : spare
  const need = covered && size ? Math.max(0, covered - free - kept) : 0
  const lift = Math.min(need, Math.max(0, centred ? free : most - size))
  const cut = need - lift
  return { most, lift, cut, under: cut ? cut + kept : 0, tight: covered > 0 && highest - covered < 310 }
}

function Panel(props: SheetProps) {
  const { title, children, header, top, footer, footerStays, side, wide, tall, still, hero } = props
  const styles = useStyles()
  const theme = useTheme()
  const { back, covered, leaving, dismiss, gone } = use(SheetSlot)
  const { width, height, insets } = useLayout()
  const reduced = useReducedMotion()
  const typing = useKeyboard()
  const keyboard = covered || leaving ? 0 : typing
  const centred = width >= 700
  const bottom = centred ? 26 : Math.max(20, insets.bottom + 8)
  const [size, setSize] = useState(0)
  const [footerSize, setFooterSize] = useState(0)
  const [openedAt] = useState(Date.now)
  const { most, lift, cut, under, tight } = useRoom(keyboard, size, bottom - 14, centred)
  const stays = footerStays || tight

  const shown = useSharedValue(0)
  const drag = useSharedValue(0)
  const lifted = useDerivedValue(() => withTiming(lift, { duration: 220, easing: ease }), [lift])

  useEffect(() => {
    shown.set(withTiming(1, { duration: centred ? timing.openCentred : timing.open, easing: ease }))
  }, [centred, shown])
  const finish = useEffectEvent(() => gone())
  useEffect(() => {
    if (!leaving) return
    const duration = reduced ? 0 : timing.close
    shown.set(withTiming(0, { duration }))
    const timer = setTimeout(() => finish(), duration + 20)
    return () => clearTimeout(timer)
  }, [leaving, reduced, shown])
  useEffect(() => {
    if (leaving) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      // The lock page lies over it, and decides what the back button does.
      if (lock.get().locked) return false
      dismiss()
      return true
    })
    return () => listener.remove()
  }, [leaving, dismiss])

  const pull = usePanGesture({
    enabled: !centred,
    activeOffsetY: 6,
    failOffsetX: [-24, 24],
    onUpdate: (event) => {
      'worklet'
      drag.set(Math.max(0, event.translationY))
    },
    onDeactivate: (event) => {
      'worklet'
      if (event.translationY > 130 || (event.translationY > 30 && event.velocityY > 800)) scheduleOnRN(dismiss)
      else drag.set(withSpring(0, spring))
    },
  })
  const distance = size || height
  const shade = useAnimatedStyle(() => ({ opacity: shown.get() }))
  const place = useAnimatedStyle(() => ({
    opacity: centred ? shown.get() : 1,
    transform: centred
      ? [{ translateY: (1 - shown.get()) * 22 - lifted.get() }, { scale: 0.985 + shown.get() * 0.015 }]
      : [{ translateY: (1 - shown.get()) * distance + drag.get() - lifted.get() }],
  }))

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const inside = useRef<ComponentRef<typeof View>>(null)
  const focused = useRef<Measured | null>(null)
  const view = useRef({ top: 0, height: 0 })
  /** Scrolls only when the field in use would be hidden, and only as far as it needs. */
  function reveal() {
    const field = focused.current?.current
    if (!field || !inside.current) return
    field.measureLayout(inside.current, (_x, y, _width, fieldHeight) => {
      const end = y + fieldHeight + 26 - view.current.height
      if (end > view.current.top) scroll.current?.scrollTo({ y: end })
    })
  }
  function showField(field: Measured) {
    focused.current = field
    if (keyboard) reveal()
  }

  const body = [styles.body, centred && styles.bodyWide, { paddingBottom: footer ? 12 : bottom }]
  return (
    <OpenedAt value={openedAt}>
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents={leaving ? 'none' : 'auto'}
        accessibilityViewIsModal={!covered && !leaving}
        aria-hidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!isTooSoon(openedAt)) dismiss()
            }}
            accessibilityLabel="Close"
            tabIndex={-1}
          />
        </Animated.View>
        <View pointerEvents="box-none" style={[styles.room, centred && styles.roomCentred, { paddingTop: insets.top }]}>
          <Animated.View
            onLayout={(event) => {
              // The size it has on its own decides how far it can move up.
              if (!keyboard) setSize(event.nativeEvent.layout.height)
            }}
            style={[
              styles.place,
              { maxWidth: side ? 900 : wide ? 720 : 560, maxHeight: cut ? size : most - (centred ? 0 : lift) },
              tall && { height: Math.min(most, highestCentred) },
              place,
            ]}
          >
            {/* Continues the sheet below its edge, for the moment the keyboard leaves before the sheet is down. */}
            {!centred && <View style={styles.skirt} />}
            <View style={[styles.panel, centred && styles.panelCentred, tall && styles.fill]}>
              {hero && <Backdrop colours={theme.hero.backdrop} />}
              <View style={[styles.main, !stays && { paddingBottom: cut }]}>
                <GestureDetector gesture={pull}>
                  <View collapsable={false}>
                    {!centred && <View style={styles.grip} />}
                    {header || (
                      <View style={[styles.head, centred && styles.headWide]}>
                        {back && <IconButton label="Back" icon="left" onPress={dismiss} style={styles.back} />}
                        <Text kind="heading" accessibilityRole="header" style={styles.title}>
                          {title}
                        </Text>
                        <IconButton label="Close" icon="close" filled onPress={dismiss} />
                      </View>
                    )}
                  </View>
                </GestureDetector>
                {top && <View style={[styles.top, centred && styles.bodyWide]}>{top}</View>}
                {still ? (
                  <View style={[styles.fill, body]}>{children}</View>
                ) : (
                  <ShowField value={showField}>
                    <ScrollView
                      ref={scroll}
                      style={[
                        styles.scroll,
                        tall && styles.grow,
                        stays && { marginBottom: Math.max(0, under - footerSize) },
                      ]}
                      contentContainerStyle={[body, tall && styles.grow]}
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                      scrollEventThrottle={32}
                      onScroll={(event) => {
                        view.current.top = event.nativeEvent.contentOffset.y
                      }}
                      onLayout={(event) => {
                        view.current.height = event.nativeEvent.layout.height
                        if (keyboard) reveal()
                      }}
                    >
                      <View ref={inside} collapsable={false} style={tall && styles.grow}>
                        {children}
                      </View>
                    </ScrollView>
                  </ShowField>
                )}
                {footer && (
                  <View
                    onLayout={(event) => setFooterSize(event.nativeEvent.layout.height)}
                    style={[
                      styles.footer,
                      centred && styles.bodyWide,
                      { paddingBottom: bottom },
                      stays && keyboard > 0 && styles.away,
                    ]}
                  >
                    {footer}
                  </View>
                )}
              </View>
              {side}
            </View>
          </Animated.View>
        </View>
      </View>
    </OpenedAt>
  )
}

const useStyles = createStyles((c) => ({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  shade: { backgroundColor: '#05060ab8' },
  room: { flex: 1, justifyContent: 'flex-end' },
  roomCentred: { justifyContent: 'center', padding: 24 },
  place: { width: '100%', flexShrink: 1, alignSelf: 'center' },
  skirt: { position: 'absolute', left: 0, right: 0, bottom: -480, height: 500, backgroundColor: c.sheet },
  panel: {
    flexDirection: 'row',
    flexShrink: 1,
    overflow: 'hidden',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: c.sheet,
  },
  panelCentred: { borderRadius: 34 },
  main: { flex: 1, minWidth: 0 },
  grip: {
    position: 'absolute',
    top: 7,
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.raisedMore,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 66,
    paddingTop: 16,
    paddingBottom: 6,
    paddingLeft: 20,
    paddingRight: 14,
  },
  headWide: { paddingTop: 22, paddingLeft: 28, paddingRight: 20 },
  back: { marginLeft: -12 },
  title: { flex: 1, fontSize: 23, lineHeight: 28, letterSpacing: -0.58 },
  top: { paddingTop: 6, paddingBottom: 8, paddingHorizontal: 20 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingTop: 6, paddingHorizontal: 20 },
  bodyWide: { paddingHorizontal: 28 },
  footer: { gap: 10, paddingTop: 10, paddingHorizontal: 20 },
  away: { opacity: 0, pointerEvents: 'none' },
}))
