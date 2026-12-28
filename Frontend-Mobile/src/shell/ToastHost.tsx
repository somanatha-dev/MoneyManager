import { use, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { Button, IconButton } from '@/components/buttons'
import { Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { feel } from '@/lib/haptics'
import { ToastContext, useApp } from '@/state/app'
import { useSheets } from '@/state/sheets'
import { ease } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

/** What was just saved, with Undo. It waits until sheets are closed. */
export function ToastHost() {
  const toast = use(ToastContext)
  const { sheets } = useSheets()
  const { setToast, save, prefs } = useApp()
  const { insets, wide } = useLayout()
  const c = useColors()
  const shown = toast && !sheets.length ? toast : null
  const { message, problem } = shown ?? {}
  useEffect(() => {
    if (message) feel[problem ? 'problem' : 'saved']()
  }, [message, problem])
  if (!shown) return null
  const undo = shown.previous ? () => save(shown.previous!, 'Change undone.', null) : shown.undo
  return (
    <View
      pointerEvents="box-none"
      style={[styles.place, { bottom: (wide ? 24 : 94) + Math.max(insets.bottom, 14) - 14 }, wide && styles.wide]}
    >
      <Animated.View
        key={shown.message}
        entering={FadeInDown.duration(380).easing(ease)}
        exiting={FadeOutDown.duration(180)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: c.ink }]}
      >
        <Tile
          icon={problem ? 'alert' : 'check'}
          tone={problem ? 'warn' : 'good'}
          size={32}
          iconSize={18}
          weight={2.4}
          round
        />
        <Text style={[styles.text, { color: c.canvas }]}>
          {prefs.hidden ? shown.message.replace(/₹[\d,.]+/g, '••••') : shown.message}
        </Text>
        {undo ? (
          <Button tone="outline" size="small" color={c.canvas} onPress={undo}>
            Undo
          </Button>
        ) : (
          <IconButton icon="close" label="Dismiss message" color={c.canvas} onPress={() => setToast(null)} />
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  wide: { alignItems: 'flex-end', right: 24 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 420,
    minHeight: 58,
    paddingVertical: 7,
    paddingLeft: 13,
    paddingRight: 7,
    borderRadius: 29,
    boxShadow: '0 24px 44px -24px #02143acc',
  },
  text: { flex: 1, fontFamily: fonts.strong, lineHeight: 21 },
})
