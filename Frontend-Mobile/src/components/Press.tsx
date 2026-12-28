import { createContext, use, type ReactNode } from 'react'
import type { AccessibilityProps, StyleProp, ViewStyle } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import { feel } from '@/lib/haptics'
import type { Point } from '@/theme/turn'

export type PressProps = Pick<
  AccessibilityProps,
  'accessibilityRole' | 'accessibilityState' | 'accessibilityHint' | 'accessibilityLiveRegion'
> & {
  label?: string
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  /** How far it shrinks while held. 1 keeps it still, for wide rows. */
  shrink?: number
  haptic?: keyof typeof feel
  selected?: boolean
  disabled?: boolean
  hitSlop?: number
  /** It is told where on the screen it was pressed. */
  onPress?: (at: Point) => void
  onLongPress?: () => void
  onPressIn?: () => void
  onPressOut?: () => void
}

const give = { in: 60, out: 180 }

/** When the sheet around a button was opened, or 0 on a page. */
export const OpenedAt = createContext(0)
/**
 * The second half of a double tap lands on the sheet that the first one opened. It is known by the time alone:
 * waiting for anything to be drawn first would leave a slow phone with dead buttons.
 */
export const isTooSoon = (openedAt: number) => Math.abs(Date.now() - openedAt) < 260

/**
 * Everything that can be pressed. The phone itself follows the finger and moves the button, so it answers
 * at once even while the app is busy drawing something.
 */
export function Press({
  label,
  shrink = 0.96,
  haptic,
  selected,
  disabled,
  onPress,
  accessibilityRole = 'button',
  accessibilityState,
  ...props
}: PressProps) {
  const openedAt = use(OpenedAt)
  return (
    <Touchable
      accessible
      accessibilityRole={accessibilityRole}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected, ...accessibilityState }}
      disabled={disabled}
      activeScale={shrink}
      activeOpacity={shrink === 1 && !disabled ? 0.55 : 1}
      animationDuration={give}
      onPress={(event) => {
        if (isTooSoon(openedAt)) return
        if (haptic) feel[haptic]()
        onPress?.(event)
      }}
      {...props}
    />
  )
}
