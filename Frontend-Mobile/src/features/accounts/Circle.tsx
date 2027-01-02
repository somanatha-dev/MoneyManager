import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { type AnimatedStyle } from 'react-native-reanimated'
import { Rays } from '@/components/charts/Rays'
import { Icon } from '@/components/Icon'
import { Text } from '@/components/Text'
import { isSuper } from '@/domain/people.js'
import { colourOf, letterOf, type Listed } from '@/domain/several.js'
import { mix } from '@/theme/colour'
import { fonts } from '@/theme/type'

const lengths = [5, 8, 4, 10, 7, 12, 5, 9, 6, 13, 8, 5, 11]
/** How much of a large circle is the ball in the middle. The rest is for its rays. */
export const ball = 0.74

/** Light falls on it from the top left, so it looks round. */
export const shine = (colour: string) =>
  `radial-gradient(ellipse 102% 102% at 30% 22%, ${mix(colour, '#ffffff', 0.36)} 0%, ${colour} 52%, ${mix(colour, '#000000', 0.26)} 100%)`
/** Its colour, as bright as light. */
export const light = (colour: string, share = 0.62) => mix(colour, '#ffffff', share)
/** Light of its colour on what is behind it, from the middle out. `reach` is how far, across and down. */
export function glow(colour: string, strength: number, reach = '50% 50%') {
  const at = (alpha: number) => light(colour, 0.18).replace('rgb', 'rgba').replace(')', `,${alpha})`)
  return `radial-gradient(ellipse ${reach} at 50% 50%, ${at(strength)} 0%, ${at(0)} 100%)`
}

type CircleProps = {
  item: Listed
  size: number
  /** What is behind it, for the edge of the small sign. */
  ground: string
  /** The large ones have rays like the dial on Home and a glow. This moves the rays. */
  rays?: StyleProp<AnimatedStyle<ViewStyle>>
}
/** One account: its letter in its colour. The super admin has a small shield. */
export function Circle({ item, size, ground, rays }: CircleProps) {
  const colour = colourOf(item)
  const inner = rays ? size * ball : size
  const sign = Math.round(inner * 0.34)
  return (
    <View style={[styles.room, { width: size, height: size }, item.out && styles.out]}>
      {!!rays && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, rays]}>
          <View style={[styles.glow, { backgroundImage: glow(colour, 0.5) }]} />
          <Rays
            {...{ size, lengths }}
            count={36}
            inner={82}
            weight={4.5}
            // One side is brighter. It goes around with them.
            tone={(down) => light(colour, 0.72 - 0.58 * down)}
          />
        </Animated.View>
      )}
      <View
        style={[
          styles.room,
          styles.ball,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: colour,
            backgroundImage: shine(colour),
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1}
          style={{ color: '#ffffff', fontFamily: fonts.display, fontSize: inner * 0.42, lineHeight: inner * 0.56 }}
        >
          {letterOf(item)}
        </Text>
      </View>
      {(isSuper(item) || item.out) && (
        <View
          style={[
            styles.sign,
            {
              width: sign,
              height: sign,
              borderRadius: sign / 2,
              right: (size - inner) / 2 - sign * 0.12,
              bottom: (size - inner) / 2 - sign * 0.12,
              borderColor: ground,
              borderWidth: Math.max(2, sign * 0.09),
            },
          ]}
        >
          <Icon name={item.out ? 'lock' : 'shield'} size={sign * 0.56} color="#1b222c" weight={2.4} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  room: { alignItems: 'center', justifyContent: 'center' },
  ball: { borderWidth: 1, borderColor: '#ffffff33' },
  glow: { position: 'absolute', top: '-24%', right: '-24%', bottom: '-24%', left: '-24%' },
  out: { opacity: 0.55 },
  sign: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
})
