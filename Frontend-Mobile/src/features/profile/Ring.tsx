import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import Svg, { Line } from 'react-native-svg'
import { Text } from '@/components/Text'
import { mix } from '@/theme/colour'
import { pop } from '@/theme/motion'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'

const pattern = [9, 13, 7, 16, 11, 19, 8, 14, 10, 21, 12, 8, 17, 9, 13]
const count = 40

/** The dial from Home, closed into a ring around the initial of an account in its colour. */
export function Ring({ children, colour, size = 172 }: { children: string; colour: string; size?: number }) {
  const { hero } = useTheme()
  const [first, middle, last] = hero.spend
  return (
    <Animated.View entering={pop} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        {Array.from({ length: count }, (_, i) => {
          const angle = (i / count) * Math.PI * 2 - Math.PI / 2
          const end = 66 + pattern[i % pattern.length]
          const down = 1 - Math.abs(count / 2 - i) / (count / 2)
          return (
            <Line
              key={i}
              x1={100 + 66 * Math.cos(angle)}
              y1={100 + 66 * Math.sin(angle)}
              x2={100 + end * Math.cos(angle)}
              y2={100 + end * Math.sin(angle)}
              stroke={down < 0.5 ? mix(last, middle, down * 2) : mix(middle, first, down * 2 - 1)}
              strokeWidth={5.5}
              strokeLinecap="round"
            />
          )
        })}
      </Svg>
      <View style={[styles.centre, { inset: size / 4, borderRadius: size / 4, backgroundColor: colour }]}>
        <Text
          maxFontSizeMultiplier={1}
          style={{ color: '#ffffff', fontFamily: fonts.display, fontSize: size / 4, lineHeight: size / 3 }}
        >
          {children}
        </Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  centre: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
})
