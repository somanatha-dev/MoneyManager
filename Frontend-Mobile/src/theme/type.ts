import type { TextStyle } from 'react-native'

// Manrope for headings and amounts, DM Sans for everything else, as on the website.
export const fonts = {
  display: 'Manrope_600SemiBold',
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  strong: 'DMSans_600SemiBold',
} as const

/** Letter spacing is written as a share of the size, as designers do. The phone needs points. */
export const display = (size: number, spacing = -0.03, line = 1.2): TextStyle => ({
  fontFamily: fonts.display,
  fontSize: size,
  letterSpacing: size * spacing,
  lineHeight: Math.round(size * line),
  fontVariant: ['tabular-nums'],
})
const text = (size: number, fontFamily: string = fonts.regular, line = 1.4): TextStyle => ({
  fontFamily,
  fontSize: size,
  lineHeight: Math.round(size * line),
})

export const kinds = {
  figure: display(40, -0.045, 1.14),
  title: display(28, -0.034, 1.15),
  headline: display(27, -0.034, 1.14),
  heading: display(20.5, -0.022),
  headingSmall: display(18, -0.022),
  amount: display(18, -0.02, 1.3),
  body: text(16),
  name: { ...text(16.5, fonts.strong, 1.3), letterSpacing: -0.16 },
  button: text(15.5, fonts.strong, 1.25),
  sub: text(14.5),
  label: text(14.5, fonts.medium, 1.3),
  small: text(13.5, fonts.regular, 1.3),
  tiny: text(12.5, fonts.medium, 1.25),
} satisfies Record<string, TextStyle>

export type Kind = keyof typeof kinds
