import { StyleSheet, View } from 'react-native'
import { Rays } from '@/components/charts/Rays'
import { Enter } from '@/components/Enter'
import { Text } from '@/components/Text'
import { shine } from '@/features/accounts/Circle'
import { mix } from '@/theme/colour'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'

const lengths = [9, 13, 7, 16, 11, 19, 8, 14, 10, 21, 12, 8, 17, 9, 13]

/** The dial from Home, closed into a ring around the initial of an account in its colour. */
export function Ring({ children, colour, size = 172 }: { children: string; colour: string; size?: number }) {
  const { hero } = useTheme()
  const [first, middle, last] = hero.spend
  return (
    <Enter as="pop" style={{ width: size, height: size }}>
      <Rays
        {...{ size, lengths }}
        count={40}
        inner={66}
        weight={5.5}
        tone={(down) => (down < 0.5 ? mix(last, middle, down * 2) : mix(middle, first, down * 2 - 1))}
      />
      <View
        style={[
          styles.centre,
          { inset: size / 4, borderRadius: size / 4, backgroundColor: colour, backgroundImage: shine(colour) },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1}
          style={{ color: '#ffffff', fontFamily: fonts.display, fontSize: size / 4, lineHeight: size / 3 }}
        >
          {children}
        </Text>
      </View>
    </Enter>
  )
}

const styles = StyleSheet.create({
  centre: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
})
