import { createContext, use, type ReactNode } from 'react'
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native'
import { palette, type Hero, type Scheme, type Tokens } from './palette'

type Theme = { scheme: Scheme; colors: Tokens; hero: Hero }

const themeOf = (scheme: Scheme, part: 'page' | 'standout'): Theme => ({
  scheme,
  colors: palette[scheme][part],
  hero: palette[scheme].hero,
})
/** Page colours turned for things that sit on the coloured header. */
function heroTheme(scheme: Scheme): Theme {
  const { page, hero } = palette[scheme]
  const { ink, muted, line, chip, solid } = hero
  const grounds = { canvas: solid, sheet: solid, card: chip, raised: chip, raisedMore: chip, navOn: chip }
  const actions = { action: ink, onAction: solid, select: ink, onSelect: solid, accentText: ink, accentSoft: chip }
  return { scheme, hero, colors: { ...page, ...grounds, ...actions, ink, muted, line, edge: line } }
}
/** Fields and tiles on a filled box take the colour of the sheet around it. */
function insetTheme(scheme: Scheme): Theme {
  const page = themeOf(scheme, 'page')
  return { ...page, colors: { ...page.colors, raised: page.colors.sheet } }
}
// Built once, so every screen shares the same objects and styles are only made once per theme.
const themes = {
  light: {
    inset: insetTheme('light'),
    page: themeOf('light', 'page'),
    standout: themeOf('light', 'standout'),
    hero: heroTheme('light'),
  },
  dark: {
    inset: insetTheme('dark'),
    page: themeOf('dark', 'page'),
    standout: themeOf('dark', 'standout'),
    hero: heroTheme('dark'),
  },
}
const ThemeContext = createContext<Theme>(themes.light.page)

export const useTheme = () => use(ThemeContext)
export const useColors = () => use(ThemeContext).colors

export function ThemeProvider({ scheme, children }: { scheme: Scheme; children: ReactNode }) {
  return <ThemeContext value={themes[scheme].page}>{children}</ThemeContext>
}

/** Everything inside takes the colours of a standout card. */
export function StandoutColors({ children }: { children: ReactNode }) {
  const { scheme } = useTheme()
  return <ThemeContext value={themes[scheme].standout}>{children}</ThemeContext>
}

/** For fields inside a filled box on a sheet. */
export function InsetColors({ children }: { children: ReactNode }) {
  const { scheme } = useTheme()
  return <ThemeContext value={themes[scheme].inset}>{children}</ThemeContext>
}

/** For anything that sits on the coloured header. */
export function HeroColors({ children }: { children: ReactNode }) {
  const { scheme } = useTheme()
  return <ThemeContext value={themes[scheme].hero}>{children}</ThemeContext>
}

/** A white ground in both themes: the page itself in light, a standout card in dark. */
export function PaperColors({ children }: { children: ReactNode }) {
  const { scheme } = useTheme()
  return <ThemeContext value={themes[scheme][scheme === 'light' ? 'page' : 'standout']}>{children}</ThemeContext>
}

type Styles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle }

/** Styles that depend on colours. Each theme's version is made the first time it is needed. */
export function createStyles<T extends Styles<T>>(make: (colors: Tokens, hero: Hero) => T & Styles<any>) {
  const made = new WeakMap<Tokens, T>()
  return function useStyles(): T {
    const { colors, hero } = useTheme()
    let styles = made.get(colors)
    if (!styles) {
      styles = StyleSheet.create(make(colors, hero)) as T
      made.set(colors, styles)
    }
    return styles
  }
}
