import { StyleSheet, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { Button, TextButton } from '@/components/buttons'
import { Tile } from '@/components/cards'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { useColors, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { usePreview } from './usePreview'

export const barHeight = 44

/** Always in view, so sample figures are never mistaken for real ones. */
export function Bar() {
  const { active, panel, exit, changePrefs, changeOptions } = usePreview()
  const { insets, columns } = useLayout()
  const { bill, billSoft } = useColors()
  return (
    <View
      style={[
        styles.bar,
        {
          height: insets.top + barHeight,
          paddingTop: insets.top,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
          backgroundColor: billSoft,
        },
      ]}
    >
      <Press label="AI preview settings" shrink={1} onPress={() => panel({ view: 'settings' })} style={styles.name}>
        <View style={[styles.dot, { backgroundColor: bill }]} />
        <Text kind="label" numberOfLines={1} style={{ color: bill, fontFamily: fonts.strong }}>
          {columns === 2 ? 'AI preview with sample data' : 'AI preview'}
        </Text>
        <Icon name="down" size={15} color={bill} />
      </Press>
      {active ? (
        <TextButton
          color={bill}
          label="Hide amounts"
          style={styles.action}
          onPress={() => changePrefs({ hidden: true })}
        >
          Hide ₹
        </TextButton>
      ) : (
        <TextButton color={bill} style={styles.action} onPress={() => changeOptions({ assistance: true })}>
          Turn on
        </TextButton>
      )}
      <TextButton color={bill} label="Leave the preview" style={styles.action} onPress={exit}>
        Exit
      </TextButton>
    </View>
  )
}

/** Hiding amounts here also hides conversations, which can repeat them. */
export function Masked() {
  const { changePrefs, exit } = usePreview()
  const { scheme, colors } = useTheme()
  return (
    <View style={[StyleSheet.absoluteFill, styles.mask, { backgroundColor: colors.canvas }]}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Tile icon="lock" size={56} iconSize={24} round />
      <Text kind="headline" center accessibilityRole="header">
        Preview hidden
      </Text>
      <Text color="muted" center>
        Amounts, conversations and sample entries are covered.
      </Text>
      <Button tone="primary" size="large" onPress={() => changePrefs({ hidden: false })} style={styles.show}>
        Show amounts
      </Button>
      <TextButton onPress={exit} style={{ alignSelf: 'center' }}>
        Leave preview
      </TextButton>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: barHeight },
  dot: { width: 9, height: 9, borderRadius: 3 },
  action: { alignSelf: 'center' },
  mask: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  show: { width: '100%', maxWidth: 320, marginTop: 8 },
})
