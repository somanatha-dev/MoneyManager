import { createContext, use, type ReactNode } from 'react'
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native'
import { palette, slate, type Backdrop, type Hero, type Palette, type Scheme, type Tokens } from './palette'

type Ground = 'page' | 'standout' | 'inset' | 'hero' | 'paper'
type Theme = {
  scheme: Scheme
  colors: Tokens
  hero: Hero
  /** A picture behind a standout card. */
  backdrop: Backdrop | null
  /** The same theme on other grounds. */
  on: Record<Ground, Theme>
}

/** Page colours turned for things that sit on the coloured header. */
function onHero({ page, hero }: Palette): Tokens {
  const { ink, muted, line, chip, solid } = hero
  const grounds = { canvas: solid, sheet: solid, card: chip, raised: chip, raisedMore: chip, navOn: chip }
  const actions = { action: ink, onAction: solid, select: ink, onSelect: solid, accentText: ink, accentSoft: chip }
  return { ...page, ...grounds, ...actions, ink, muted, line, edge: line }
}
function makeTheme(scheme: Scheme, colours: Palette): Theme {
  const { page, standout, hero, standoutBackdrop } = colours
  const on = {} as Theme['on']
  const make = (colors: Tokens, backdrop: Backdrop | null = null): Theme => ({ scheme, colors, hero, backdrop, on })
  on.page = make(page)
  on.standout = make(standout, standoutBackdrop)
  // Fields and tiles on a filled box take the colour of the sheet around it.
  on.inset = make({ ...page, raised: page.sheet })
  on.hero = make(onHero(colours))
  on.paper = scheme === 'light' ? on.page : on.standout
  return on.page
}
// Built once, so every screen shares the same objects and styles are only made once per theme.
const themes = {
  money: { light: makeTheme('light', palette.light), dark: makeTheme('dark', palette.dark) },
  control: { light: makeTheme('light', slate.light), dark: makeTheme('dark', slate.dark) },
}
const ThemeContext = createContext<Theme>(themes.money.light)

export const useTheme = () => use(ThemeContext)
export const useColors = () => use(ThemeContext).colors

type ProviderProps = { scheme: Scheme; control?: boolean; children: ReactNode }
/** `control` is for the super admin page, which has colours of its own. */
export function ThemeProvider({ scheme, control, children }: ProviderProps) {
  return <ThemeContext value={themes[control ? 'control' : 'money'][scheme]}>{children}</ThemeContext>
}

function on(ground: Ground) {
  return function Ground({ children }: { children: ReactNode }) {
    return <ThemeContext value={useTheme().on[ground]}>{children}</ThemeContext>
  }
}
/** Everything inside takes the colours of a standout card. */
export const StandoutColors = on('standout')
/** For fields inside a filled box on a sheet. */
export const InsetColors = on('inset')
/** For anything that sits on the coloured header. */
export const HeroColors = on('hero')
/** A white ground in both themes: the page itself in light, a standout card in dark. */
export const PaperColors = on('paper')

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
