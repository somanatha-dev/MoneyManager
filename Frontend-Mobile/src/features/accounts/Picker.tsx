import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, type ComponentRef } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { BrandMark, Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { leftText } from '@/domain/leaving.js'
import { addTitle, lineOf, pickTitle, type Listed } from '@/domain/several.js'
import { several } from '@/state/account'
import { useSeveral } from '@/state/useSeveral'
import { ease } from '@/theme/motion'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { Circle } from './Circle'

type Box = ComponentRef<typeof View>
type Spot = { x: number; y: number; size: number }
/** Where the circle that was pressed is on the screen. From there it goes to the middle. */
const pressed: { at: Spot | null } = { at: null }

/** Opens an account with its circle on the way to the middle. */
export function openFrom(box: Box | null, id: string) {
  const at = box?.getBoundingClientRect?.()
  pressed.at = at?.width ? { x: at.x + at.width / 2, y: at.y + at.height / 2, size: at.width } : null
  several.go(id)
}

function Choice({ item, size }: { item: Listed; size: number }) {
  const { hero } = useTheme()
  const box = useRef<Box>(null)
  const line = lineOf(item)
  return (
    <Press
      label={[item.name, line].filter(Boolean).join(', ')}
      haptic="tap"
      shrink={0.93}
      style={[styles.choice, { width: size + 20 }]}
      onPress={() => openFrom(box.current, item.id)}
    >
      <View ref={box} collapsable={false}>
        <Circle item={item} size={size} dial={[hero.spend[0], hero.spend[2]]} ground={hero.solid} />
      </View>
      <Text center numberOfLines={1} style={styles.name}>
        {item.name}
      </Text>
      <Text center kind="sub" numberOfLines={1}>
        {line || ' '}
      </Text>
    </Press>
  )
}

function AddOne({ size }: { size: number }) {
  const { hero } = useTheme()
  const inner = size * 0.74
  return (
    <Press
      label={addTitle}
      haptic="tap"
      shrink={0.93}
      style={[styles.choice, { width: size + 20 }]}
      onPress={several.add}
    >
      <View style={[styles.middle, { width: size, height: size }]}>
        <View
          style={[
            styles.middle,
            styles.dashed,
            { width: inner, height: inner, borderRadius: inner / 2, borderColor: hero.muted },
          ]}
        >
          <Icon name="plus" size={inner * 0.36} color={hero.ink} />
        </View>
      </View>
      <Text center numberOfLines={1} style={styles.name}>
        {addTitle}
      </Text>
      <Text kind="sub"> </Text>
    </Press>
  )
}

/** The first thing to see when this phone has several accounts. It never shows an amount or an address. */
export function Picker() {
  const { hero } = useTheme()
  const { list, closed } = useSeveral()
  const { width, height, insets } = useLayout()
  useEffect(() => {
    // Nobody is open, so there is nothing to go back to.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp()
      return true
    })
    return () => back.remove()
  }, [])
  const low = height < 520
  // Two beside each other, also on the smallest phone.
  const size = Math.min(132, (width - 94) / 2, low ? 104 : 132)
  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }]}
      accessibilityViewIsModal
    >
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <HeroColors>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.page, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}
        >
          <View style={styles.head}>
            {!low && <BrandMark width={56} color={hero.ink} />}
            <Text center accessibilityRole="header" style={display(width < 360 ? 28 : 32, -0.035, 1.15)}>
              {pickTitle}
            </Text>
            {!!closed && (
              <Text center color="muted" accessibilityLiveRegion="polite" style={styles.news}>
                {leftText(closed)}
              </Text>
            )}
          </View>
          <View style={styles.choices}>
            {list.map((item) => (
              <Choice key={item.id} item={item} size={size} />
            ))}
            {!several.isFull() && <AddOne size={size} />}
          </View>
        </ScrollView>
      </HeroColors>
    </Animated.View>
  )
}

const large = 168
/**
 * While the pages change from one account to another: the circle that was chosen moves to the middle, and nothing of either
 * account shows before the new one is ready.
 */
export function OnTheWay({ id, quick }: { id: string; quick: boolean }) {
  const { hero } = useTheme()
  const { list } = useSeveral()
  const { width, height } = useLayout()
  const item = list.find((other) => other.id === id)
  const from = pressed.at
  const way = useSharedValue(0)
  const cover = useSharedValue(quick ? 1 : 0)
  useEffect(() => {
    way.set(withTiming(1, { duration: 380, easing: ease }))
    cover.set(withTiming(1, { duration: 80 }))
    return () => void (pressed.at = null)
  }, [way, cover])
  const start = from
    ? { x: from.x - width / 2, y: from.y - height / 2, scale: from.size / large }
    : { x: 0, y: 24, scale: 0.8 }
  const ground = useAnimatedStyle(() => ({ opacity: cover.get() }))
  const moved = useAnimatedStyle(() => {
    const left = 1 - way.get()
    return {
      transform: [
        { translateX: start.x * left },
        { translateY: start.y * left },
        { scale: start.scale + (1 - start.scale) * way.get() },
      ],
    }
  })
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, way.get() * 2 - 1) }))
  return (
    <Animated.View exiting={FadeOut.duration(220)} style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }, ground]}>
        <Backdrop colours={hero.backdrop} />
      </Animated.View>
      <StatusBar style="light" />
      {item && (
        <HeroColors>
          <View style={[StyleSheet.absoluteFill, styles.middle]}>
            <Animated.View style={moved}>
              <Circle item={item} size={large} dial={[hero.spend[0], hero.spend[2]]} ground={hero.solid} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.below, { top: height / 2 + large / 2 + 14 }, words]}>
            <Text center accessibilityLiveRegion="polite" style={display(26, -0.03, 1.2)}>
              {item.name}
            </Text>
          </Animated.View>
        </HeroColors>
      )}
    </Animated.View>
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
    gap: 14,
    maxWidth: 760,
  },
  choice: { alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: 24 },
  name: { fontSize: 17, lineHeight: 23, marginTop: 6 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  dashed: { borderWidth: 2, borderStyle: 'dashed' },
  below: { position: 'absolute', left: 24, right: 24 },
})
