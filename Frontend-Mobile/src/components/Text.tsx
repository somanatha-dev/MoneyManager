import { Text as NativeText, type TextProps as NativeProps } from 'react-native'
import type { Tokens } from '@/theme/palette'
import { useColors } from '@/theme/ThemeProvider'
import { kinds, type Kind } from '@/theme/type'

type ColorName = { [K in keyof Tokens]: Tokens[K] extends string ? K : never }[keyof Tokens]
type TextProps = NativeProps & {
  kind?: Kind
  color?: ColorName
  center?: boolean
  /** For words in a place of a fixed size, such as a button in a row. They grow less. */
  tight?: boolean
}

/** All text in the app. It follows the phone's text size, up to a point where layouts still hold. */
export function Text({ kind = 'body', color, center, tight, style, ...props }: TextProps) {
  const colors = useColors()
  const muted = kind === 'sub' || kind === 'small' || kind === 'label'
  return (
    <NativeText
      maxFontSizeMultiplier={tight ? 1.1 : 1.25}
      style={[kinds[kind], { color: colors[color || (muted ? 'muted' : 'ink')] }, center && centred, style]}
      {...props}
    />
  )
}
const centred = { textAlign: 'center' } as const
