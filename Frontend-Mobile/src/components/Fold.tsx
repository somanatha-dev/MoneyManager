import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated'
import { spring } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { Enter } from './Enter'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

/** Less common choices, out of the way until they are wanted. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors()
  const [open, setOpen] = useState(false)
  const turn = useDerivedValue(() => withSpring(open ? 1 : 0, spring), [open])
  const shape = useAnimatedStyle(() => ({ transform: [{ rotate: turn.get() * 45 + 'deg' }] }))
  return (
    <View style={[styles.fold, { borderColor: c.line }]}>
      <Press
        shrink={1}
        label={title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <Text kind="name">{title}</Text>
        <Animated.View style={shape}>
          <Icon name="plus" color={c.muted} />
        </Animated.View>
      </Press>
      {open && (
        <Enter as="appear" style={styles.inside}>
          {children}
        </Enter>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fold: { borderTopWidth: 1, borderBottomWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54 },
  inside: { gap: 16, paddingBottom: 16 },
})
