import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { gradient } from '@/components/Backdrop'
import { IconButton } from '@/components/buttons'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { billIcon } from '@/domain/billCards.js'
import { amend, cadence, relative, retire } from '@/domain/bills.js'
import { billCommand, occurrenceCommand } from '@/domain/commands.js'
import { label } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Stop } from '@/theme/palette'
import { ease } from '@/theme/motion'
import { useTheme } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { BillCard as Card } from '@/types'
import type { BillStackState } from './useBillStack'

export const stackHeight = 344
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const sheen: Stop[] = [
  ['#ffffff00', 0.3],
  ['#ffffff1a', 0.46],
  ['#ffffff00', 0.62],
]
const faceOf = (stops: Stop[]) => gradient(112, sheen) + ', ' + gradient(155, stops)

type CardProps = {
  card: Card
  index: number
  phase?: 'stamp' | 'lift'
  width: number
  /** How far a finger has moved the front card. */
  drag: SharedValue<number>
  onPay: (card: Card) => void
  onResume: (card: Card) => void
  onFront: () => void
}

function BillCard({ card, index, phase, width, drag, onPay, onResume, onFront }: CardProps) {
  const { fmt, today } = useApp()
  const { hero } = useTheme()
  const { narrow } = useLayout()
  const { b, item, paused, tone } = card
  const front = index === 0
  const flying = front && !!phase
  const refill = b.interval === null
  const look = hero.bills[paused ? 3 : tone - 1]
  const amount = item ? item.amount : b.amount
  const [icon, action] =
    paused && !item ? ['play', 'Resume'] : refill ? ['drop', 'Record a refill'] : ['check', 'Mark as paid']

  // The amount is as large as the card allows.
  const estimate = !!item?.estimate && !!amount
  const price = amount ? fmt(amount) : 'No price yet'
  const room = width - (narrow ? 32 : 40) - (estimate ? 70 : 0)
  const size = Math.min(amount ? 56 : 30, room / (price.length * 0.56))

  const place = useDerivedValue(() => withSpring(Math.min(index, 3), { duration: 560, dampingRatio: 0.78 }), [index])
  const lift = useDerivedValue(
    () => withTiming(flying && phase === 'lift' ? 1 : 0, { duration: 340, easing: ease }),
    [flying, phase]
  )
  const inFront = useDerivedValue(() => withTiming(front ? 1 : 0, { duration: 250 }), [front])
  const shape = useAnimatedStyle(() => {
    const at = place.get()
    const up = lift.get()
    const pulled = drag.get() * inFront.get()
    return {
      opacity: interpolate(at, [2, 3], [1, 0], 'clamp'),
      transform: [
        { translateX: at * width * 0.082 + up * width * 0.38 + pulled },
        { translateY: -up * stackHeight * 0.08 },
        { rotate: up * 11 + (pulled / width) * 9 + 'deg' },
        { scale: 1 - at * 0.075 + up * 0.02 },
      ],
    }
  })
  const shade = useAnimatedStyle(() => ({ opacity: place.get() * 0.13 }))
  // Only the front card shows its details. The edges behind it stay plain.
  const details = useAnimatedStyle(() => ({ opacity: inFront.get() }))
  return (
    <Animated.View
      aria-hidden={!front}
      importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
      style={[styles.card, { zIndex: flying ? 9 : 5 - Math.min(index, 4), padding: narrow ? 16 : 20 }, shape]}
    >
      <View style={[styles.clip, { backgroundImage: faceOf(look.stops) }]} />
      <Animated.View style={[styles.details, details]} pointerEvents={front ? 'auto' : 'none'}>
        <View style={styles.top}>
          <View style={[styles.chip, { backgroundColor: look.chip }]}>
            <Icon name={billIcon(b)} size={26} weight={2} color={look.ink} />
          </View>
          {phase === 'stamp' && front ? (
            <Animated.View entering={ZoomIn.duration(260)}>
              <View style={[styles.stamp, { borderColor: look.ink }]}>
                <Text style={[display(23, -0.01), { color: look.ink }]}>Paid</Text>
              </View>
            </Animated.View>
          ) : (
            <View style={[styles.tag, { backgroundColor: look.chip }]}>
              {paused && <Icon name="pause" size={14} weight={2.4} color={look.ink} />}
              <Text kind="label" style={{ color: look.ink }}>
                {paused ? 'Paused' : item ? relative(item.due, today) : 'When needed'}
              </Text>
            </View>
          )}
        </View>
        <Text numberOfLines={2} style={[display(22, -0.022), { color: look.ink }]}>
          {b.name}
        </Text>
        <Text numberOfLines={2} style={[styles.when, { color: look.muted }]}>
          {item
            ? `${label(item.due, { weekday: 'short', day: 'numeric', month: 'short' })}, ${lower(cadence(b.interval))}`
            : paused
              ? 'Nothing due while paused'
              : 'No due date'}
        </Text>
        <View style={styles.price}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1} style={[display(size, -0.05, 1.1), { color: look.ink }]}>
            {price}
          </Text>
          {estimate && (
            <Text maxFontSizeMultiplier={1} style={[styles.estimate, { color: look.muted }]}>
              estimate
            </Text>
          )}
        </View>
        <Press
          label={action + ', ' + b.name}
          haptic="tap"
          disabled={flying}
          onPress={() => (paused && !item ? onResume(card) : onPay(card))}
          style={styles.action}
        >
          <Icon name={icon} size={20} weight={2.3} color="#17131a" />
          <Text kind="button" style={{ color: '#17131a' }}>
            {action}
          </Text>
        </Press>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.clip, { backgroundColor: '#05060a' }, shade]} />
      {!front && <Press shrink={1} onPress={onFront} style={StyleSheet.absoluteFill} />}
    </Animated.View>
  )
}

type SideProps = { icon: string; name: string; strong?: boolean; disabled?: boolean; onPress: () => void }

function SideButton({ icon, name, strong, disabled, onPress }: SideProps) {
  const { hero } = useTheme()
  return (
    <Press label={name} haptic="tap" disabled={disabled} shrink={0.92} onPress={onPress} style={styles.side}>
      <View style={[styles.sideInner, disabled && { opacity: 0.38 }]}>
        <View style={[styles.sideIcon, { backgroundColor: strong ? hero.ink : hero.chip }]}>
          <Icon name={icon} size={20} weight={2} color={strong ? hero.solid : hero.ink} />
        </View>
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={[styles.sideText, { color: hero.ink }]}>
          {name}
        </Text>
      </View>
    </Press>
  )
}

function FirstBill() {
  const { open } = useApp()
  const { hero } = useTheme()
  return (
    <Press
      shrink={0.98}
      label="Add your first bill"
      onPress={() => open('addBill')}
      style={[styles.first, { borderColor: hero.line }]}
    >
      <View style={[styles.chip, { backgroundColor: hero.chip }]}>
        <Icon name="plus" size={26} color={hero.ink} />
      </View>
      <Text style={[display(21, -0.02), { color: hero.ink }]}>Add your first bill</Text>
      <Text style={{ color: hero.muted }}>Rent, Wi-Fi or electricity</Text>
    </Press>
  )
}

/** The bills as a stack of cards. The front one can be paid, edited, skipped or paused, and flicked aside. */
export function BillStack({ stack, width }: { stack: BillStackState; width: number }) {
  const { db, today, open, save } = useApp()
  const { narrow } = useLayout()
  const { list, phase, busy, fly, bring } = stack
  const drag = useSharedValue(0)
  const front = list[0]
  const turn = (by: 1 | -1) => bring((by > 0 ? list[1] : list[list.length - 1]).group)
  const flick = usePanGesture({
    enabled: !busy && list.length > 1,
    activeOffsetX: [-10, 10],
    failOffsetY: [-12, 12],
    onUpdate: ({ translationX }) => {
      'worklet'
      drag.set(translationX)
    },
    onDeactivate: ({ translationX, velocityX }) => {
      'worklet'
      const reach = translationX + velocityX * 0.1
      if (Math.abs(reach) > 80) scheduleOnRN(turn, reach < 0 ? 1 : -1)
      drag.set(withSpring(0, { duration: 420, dampingRatio: 0.8 }))
    },
  })
  if (!front) return <FirstBill />

  const { b, item, live, paused } = front
  const pay = (card: Card) =>
    open('payment', { b: card.b, item: card.item || { b: card.b }, onPaid: () => fly(card, true) })
  const resume = (card: Card) => card.live && open('resume', { b: card.live })
  const skip = () =>
    item &&
    save(amend(db, item, { skip: true }), b.name + ' skipped once.', occurrenceCommand(item, { skip: true })) &&
    fly(front)
  const pause = () =>
    live && save(retire(db, live, today, 'paused'), b.name + ' paused.', billCommand(live, 'pause')) && fly(front)
  const [gap, right] = narrow ? [8, 30] : [16, 48]
  const card = width - 66 - gap - right
  return (
    <View style={[styles.stage, { width, gap }]}>
      <View style={styles.sides}>
        <SideButton
          icon="edit"
          name="Edit"
          disabled={busy || !live}
          onPress={() => live && open('editBill', { b: live, item: item?.b.id === live.id ? item : undefined })}
        />
        <SideButton icon="skip" name="Skip once" disabled={busy || !item} onPress={skip} />
        {paused ? (
          <SideButton icon="play" name="Resume" strong disabled={busy} onPress={() => resume(front)} />
        ) : (
          <SideButton icon="pause" name="Pause" disabled={busy || !live} onPress={pause} />
        )}
        <SideButton icon="clock" name="History" disabled={busy} onPress={() => open('bill', { b, item })} />
      </View>
      <GestureDetector gesture={flick}>
        <View collapsable={false} style={{ width: card, height: stackHeight }}>
          {/* A steady order keeps every card mounted, so its move can be animated. */}
          {[...list]
            .sort((one, two) => one.group.localeCompare(two.group))
            .map((item) => (
              <BillCard
                key={item.group}
                card={item}
                index={list.indexOf(item)}
                width={card}
                {...{ phase, drag }}
                onPay={pay}
                onResume={resume}
                onFront={() => bring(item.group)}
              />
            ))}
        </View>
      </GestureDetector>
    </View>
  )
}

function Dot({ on, ink, rest }: { on: boolean; ink: string; rest: string }): ReactNode {
  const wide = useDerivedValue(() => withTiming(on ? 1 : 0, { duration: 300, easing: ease }), [on])
  const shape = useAnimatedStyle(() => ({ width: 7 + wide.get() * 11 }))
  return <Animated.View style={[styles.dot, { backgroundColor: on ? ink : rest }, shape]} />
}

export function StackDots({ cards, stack }: { cards: Card[]; stack: BillStackState }) {
  const { colors } = useTheme()
  const front = stack.list[0]
  if (cards.length < 2) return null
  const at = cards.findIndex((card) => card.group === front.group)
  const go = (by: number) => stack.bring(cards[(at + by + cards.length) % cards.length].group)
  return (
    <View style={styles.dots}>
      <IconButton
        icon="left"
        label="Previous bill"
        color={colors.muted}
        style={styles.dotButton}
        onPress={() => go(-1)}
      />
      {cards.map((card, i) => (
        <Dot key={card.group} on={i === at} ink={colors.ink} rest={colors.raisedMore} />
      ))}
      <IconButton icon="right" label="Next bill" color={colors.muted} style={styles.dotButton} onPress={() => go(1)} />
    </View>
  )
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignSelf: 'center' },
  sides: { width: 66, height: 290, justifyContent: 'space-between' },
  side: { width: 66 },
  sideInner: { alignItems: 'center', gap: 6 },
  sideIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sideText: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 17 },
  card: { ...StyleSheet.absoluteFill, borderRadius: 30, boxShadow: '0 30px 40px -26px #000000b0' },
  clip: { ...StyleSheet.absoluteFill, borderRadius: 30, overflow: 'hidden' },
  details: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 'auto' },
  chip: { width: 48, height: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stamp: {
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderWidth: 3,
    borderRadius: 12,
    transform: [{ rotate: '-9deg' }],
  },
  when: { fontSize: 15, lineHeight: 21 },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2, marginBottom: 12 },
  estimate: { fontFamily: fonts.medium, fontSize: 15 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: '#ffffff',
  },
  first: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 8,
    width: '94%',
    maxWidth: 420,
    height: 260,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 30,
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { height: 5, borderRadius: 3 },
  dotButton: { width: 36 },
})
