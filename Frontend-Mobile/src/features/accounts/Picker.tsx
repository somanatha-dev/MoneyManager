import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { Enter } from '@/components/Enter'
import { BrandMark, Icon } from '@/components/Icon'
import { useLeaving } from '@/components/Over'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { leftText } from '@/domain/leaving.js'
import { addTitle, colourOf, lineOf, pickTitle, type Listed } from '@/domain/several.js'
import { moves, several } from '@/state/account'
import { usePrepared, useSeveral } from '@/state/useSeveral'
import { ease } from '@/theme/motion'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { ball, Circle, glow, light } from './Circle'
import { useTurned, useTurning } from './turning'

type Box = ComponentRef<typeof View>
type Spot = { x: number; y: number; size: number; bare: boolean }
/** Where the circle that was pressed is on the screen. From there it goes to the middle. */
const pressed: { at: Spot | null } = { at: null }

/** Opens an account with its circle on the way to the middle. A `bare` one has no rays yet. */
export function openFrom(box: Box | null, id: string, bare = false) {
  const at = box?.getBoundingClientRect?.()
  const size = (at?.width ?? 0) / (bare ? ball : 1)
  pressed.at = at?.width ? { x: at.x + at.width / 2, y: at.y + at.height / 2, size, bare } : null
  several.go(id)
}

function Choice({ item, size, index, gone }: { item: Listed; size: number; index: number; gone: boolean }) {
  const { hero } = useTheme()
  const rays = useTurned()
  const box = useRef<Box>(null)
  const line = lineOf(item)
  return (
    <Enter as="bloom" index={index}>
      <Press
        label={[item.name, line].filter(Boolean).join(', ')}
        haptic="tap"
        shrink={0.93}
        style={[styles.choice, { width: size + 12 }]}
        onPress={() => openFrom(box.current, item.id)}
      >
        {/* Once it is on its way to the middle, it is not here any more. */}
        <View ref={box} collapsable={false} style={gone && styles.gone}>
          <Circle item={item} size={size} ground={hero.solid} rays={rays} />
        </View>
        <Text center numberOfLines={1} style={styles.name}>
          {item.name}
        </Text>
        <Text center kind="sub" numberOfLines={1}>
          {line || ' '}
        </Text>
      </Press>
    </Enter>
  )
}

function AddOne({ size, index }: { size: number; index: number }) {
  const { hero } = useTheme()
  const inner = size * ball
  return (
    <Enter as="bloom" index={index}>
      <Press
        label={addTitle}
        haptic="tap"
        shrink={0.93}
        style={[styles.choice, { width: size + 12 }]}
        onPress={several.add}
      >
        <View style={[styles.middle, { width: size, height: size }]}>
          <View style={[styles.middle, styles.glass, { width: inner, height: inner, borderRadius: inner / 2 }]}>
            <Icon name="plus" size={inner * 0.34} color={hero.ink} />
          </View>
        </View>
        <Text center numberOfLines={1} style={styles.name}>
          {addTitle}
        </Text>
        <Text kind="sub"> </Text>
      </Press>
    </Enter>
  )
}

/** The first thing to see when this phone has several accounts. It never shows an amount or an address. */
export function Picker() {
  const { hero } = useTheme()
  const { list, closed, going } = useSeveral()
  const { width, height, insets, wide } = useLayout()
  usePrepared()
  useEffect(() => {
    // Nobody is open, so there is nothing to go back to.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp()
      return true
    })
    return () => back.remove()
  }, [])
  const low = height < 520
  const count = list.length + (several.isFull() ? 0 : 1)
  // Two beside each other, also on the smallest phone, and all of them without scrolling on most.
  const size = Math.min(low ? 108 : wide ? 180 : count > 4 ? 128 : 150, (width - 76) / 2)
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }]} accessibilityViewIsModal>
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <HeroColors>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.page, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}
        >
          <Enter style={styles.head}>
            {!low && <BrandMark width={56} color={hero.ink} />}
            <Text center accessibilityRole="header" style={display(width < 360 ? 28 : 32, -0.035, 1.15)}>
              {pickTitle}
            </Text>
            {!!closed && (
              <Text center color="muted" accessibilityLiveRegion="polite" style={styles.news}>
                {leftText(closed)}
              </Text>
            )}
          </Enter>
          <View style={styles.choices}>
            {list.map((item, index) => (
              <Choice key={item.id} {...{ item, size, index }} gone={going === item.id} />
            ))}
            {!several.isFull() && <AddOne size={size} index={list.length} />}
          </View>
        </ScrollView>
      </HeroColors>
    </View>
  )
}

const large = 176
const glide = Easing.bezier(0.45, 0, 0.1, 1)
/**
 * While the pages change from one account to another. It takes about a second, so that it can be seen what happens: the
 * circle that was chosen moves to the middle and the page takes on its light (`way`), its rays go around once (`spin`), and
 * light spreads from it when it has arrived (`ring`). Then it comes closer and fades, and the account is there (`leave`).
 * Nothing of either account shows before that. See `moves` in state/account.ts.
 */
export function OnTheWay({ id }: { id: string }) {
  const { hero: now } = useTheme()
  // The super admin page has other colours. They must not change on the way.
  const [hero] = useState(now)
  const { list } = useSeveral()
  const { width, height } = useLayout()
  const leaving = useLeaving()
  const turned = useTurning()
  const [from] = useState(pressed.at)
  const item = list.find((other) => other.id === id)
  const [ground, way, spin, words, ring, leave] = [
    ...[useSharedValue(0), useSharedValue(0), useSharedValue(0)],
    ...[useSharedValue(0), useSharedValue(0), useSharedValue(0)],
  ]
  useEffect(() => {
    ground.set(withTiming(1, { duration: moves.begin - 40, easing: Easing.out(Easing.quad) }))
    way.set(withTiming(1, { duration: 540, easing: glide }))
    spin.set(withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }))
    words.set(withDelay(300, withTiming(1, { duration: 380, easing: ease })))
    ring.set(withDelay(520, withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) })))
  }, [ground, way, spin, words, ring])
  useEffect(() => {
    if (leaving) leave.set(withTiming(1, { duration: moves.leave, easing: Easing.inOut(Easing.quad) }))
  }, [leaving, leave])
  const start = from
    ? { x: from.x - width / 2, y: from.y - height / 2, scale: from.size / large }
    : { x: 0, y: 24, scale: 0.8 }
  // Without a place to come from it only appears. From a bare circle, its rays do.
  const [shows, grows] = [!!from, !!from && !from.bare]
  const covering = useAnimatedStyle(() => ({ opacity: ground.get() }))
  const lit = useAnimatedStyle(() => ({ opacity: way.get() }))
  const moved = useAnimatedStyle(() => {
    const left = 1 - way.get()
    return {
      opacity: (shows ? 1 : way.get()) * Math.max(0, 1 - leave.get() * 1.5),
      transform: [
        { translateX: start.x * left },
        { translateY: start.y * left },
        { scale: (start.scale + (1 - start.scale) * way.get()) * (1 + leave.get() * 0.9) },
      ],
    }
  })
  const rays = useAnimatedStyle(() => ({
    opacity: grows ? 1 : way.get(),
    transform: [{ rotate: turned.get() + spin.get() * 300 + 'deg' }],
  }))
  const spread = useAnimatedStyle(() => ({
    opacity: ring.get() && 0.6 * (1 - ring.get()),
    transform: [{ scale: 1 + ring.get() * 0.85 }],
  }))
  const named = useAnimatedStyle(() => ({
    opacity: words.get() * (1 - leave.get()),
    transform: [{ translateY: 14 * (1 - words.get()) }],
  }))
  const colour = item && colourOf(item)
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }, covering]}>
        <Backdrop colours={hero.backdrop} />
      </Animated.View>
      <StatusBar style="light" />
      {item && colour && (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: glow(colour, 0.26, '125% 58%') }, lit]} />
          <View style={[StyleSheet.absoluteFill, styles.middle]}>
            <Animated.View style={[styles.ring, { borderColor: light(colour) }, spread]} />
          </View>
          <View style={[StyleSheet.absoluteFill, styles.middle]}>
            <Animated.View style={moved}>
              <Circle item={item} size={large} ground={hero.solid} rays={rays} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.below, { top: height / 2 + large / 2 + 18 }, named]}>
            <Text center accessibilityLiveRegion="polite" style={[display(28, -0.03, 1.2), { color: hero.ink }]}>
              {item.name}
            </Text>
          </Animated.View>
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', gap: 34, paddingHorizontal: 20 },
  head: { alignItems: 'center', gap: 16 },
  news: { maxWidth: 340 },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 12,
    maxWidth: 1060,
  },
  choice: { alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: 24 },
  gone: { opacity: 0 },
  name: { ...display(18, -0.015, 1.3), marginTop: 8 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: '#ffffff14', borderWidth: 1.5, borderColor: '#ffffff47' },
  ring: { width: large * ball, height: large * ball, borderRadius: large, borderWidth: 3, position: 'absolute' },
  below: { position: 'absolute', left: 24, right: 24 },
})
