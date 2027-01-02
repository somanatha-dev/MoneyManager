import { use, useEffect } from 'react'
import { StyleSheet } from 'react-native'
import { Button, IconButton } from '@/components/buttons'
import { Tile } from '@/components/cards'
import { Enter } from '@/components/Enter'
import { Over } from '@/components/Over'
import { Text } from '@/components/Text'
import { feel } from '@/lib/haptics'
import { ToastContext, useApp, type Toast } from '@/state/app'
import { useSheets } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

/** What was just saved, with Undo. It waits until sheets are closed. */
export function ToastHost() {
  const toast = use(ToastContext)
  const { sheets } = useSheets()
  const { insets, wide } = useLayout()
  const shown = toast && !sheets.length ? toast : null
  const { message, problem } = shown ?? {}
  useEffect(() => {
    if (message) feel[problem ? 'problem' : 'saved']()
  }, [message, problem])
  const bottom = (wide ? 24 : 94) + Math.max(insets.bottom, 14) - 14
  return (
    <Over loose time={180} drop={25} style={[styles.place, { bottom }, wide && styles.wide]}>
      {shown && <Said key={shown.message} toast={shown} />}
    </Over>
  )
}

function Said({ toast }: { toast: Toast }) {
  const { setToast, prefs } = useApp()
  const c = useColors()
  const { message, problem, undo } = toast
  return (
    <Enter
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
        {prefs.hidden ? message.replace(/₹[\d,.]+/g, '••••') : message}
      </Text>
      {undo ? (
        <Button tone="outline" size="small" color={c.canvas} onPress={undo}>
          Undo
        </Button>
      ) : (
        <IconButton icon="close" label="Dismiss message" color={c.canvas} onPress={() => setToast(null)} />
      )}
    </Enter>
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
