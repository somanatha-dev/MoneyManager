import './setup'
import { glow, shine } from '@/features/accounts/Circle'
import { palette, slate } from '@/theme/palette'

/** How React Native itself reads what is written as in CSS. */
const { default: readGradient } = require('react-native/Libraries/StyleSheet/processBackgroundImage')

type Tree = { [name: string]: unknown }
// Lists may differ in length, such as the steps of a gradient.
const shape = (value: unknown): unknown =>
  Array.isArray(value)
    ? 'list'
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value as Tree).map(([name, inner]) => [name, shape(inner)]))
      : typeof value
const schemes = ['light', 'dark'] as const
const sides = { money: palette, control: slate }
const surfaces = (['money', 'control'] as const).flatMap((side) =>
  schemes.flatMap((scheme) =>
    (['page', 'standout'] as const).map((on) => ({ name: `${side} ${scheme} ${on}`, c: sides[side][scheme][on] }))
  )
)

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}
const solid = (colour: string) => /^#[0-9a-f]{6}$/i.test(colour)

test('both themes name the same colours', () => {
  expect(shape(palette.light.page)).toEqual(shape(palette.dark.page))
  expect(shape(palette.light.standout)).toEqual(shape(palette.dark.standout))
  expect(shape(palette.light.hero)).toEqual(shape(palette.dark.hero))
})

test('the super admin page is grey, and cannot be mixed up with money', () => {
  for (const scheme of schemes) {
    const [own, usual] = [slate[scheme], palette[scheme]]
    for (const name of ['canvas', 'accent', 'accentText', 'accentSoft'] as const)
      expect(own.page[name]).not.toBe(usual.page[name])
    expect(own.hero.solid).not.toBe(usual.hero.solid)
    for (const text of [own.hero.ink, own.hero.muted]) expect(contrast(text, own.hero.solid)).toBeGreaterThan(4.5)
  }
})

test.each(surfaces)('text is easy to read on $name', ({ c }) => {
  const pairs: Record<string, [string, string]> = {
    ink: [c.ink, c.sheet],
    'ink on canvas': [c.ink, c.canvas],
    'ink on raised': [c.ink, c.raised],
    'ink on raisedMore': [c.ink, c.raisedMore],
    muted: [c.muted, c.sheet],
    'muted on canvas': [c.muted, c.canvas],
    'muted on raised': [c.muted, c.raised],
    accentText: [c.accentText, c.sheet],
    'accentText on accentSoft': [c.accentText, c.accentSoft],
    good: [c.good, c.goodSoft],
    warn: [c.warn, c.warnSoft],
    danger: [c.danger, c.dangerSoft],
    onAction: [c.onAction, c.action],
    onSelect: [c.onSelect, c.select],
    strip: [c.strip.ink, c.strip.button],
    'strip on': [c.strip.onInk, c.strip.on],
    ...Object.fromEntries(c.heat.map(({ ink, fill }, i) => ['heat ' + i, [ink, fill]])),
    ...Object.fromEntries(Object.entries(c.tints).map(([name, { ink, soft }]) => ['tint ' + name, [ink, soft]])),
    ...Object.fromEntries(Object.entries(c.blocks).map(([name, { ink, fill }]) => ['block ' + name, [ink, fill]])),
  }
  // See-through colours lie on a picture, so they are checked by eye.
  const faint = Object.entries(pairs)
    .filter(([, [text, ground]]) => solid(text) && solid(ground) && contrast(text, ground) < 4.5)
    .map(([name, [text, ground]]) => `${name}: ${contrast(text, ground).toFixed(2)}`)
  expect(faint).toEqual([])
})

// A browser understands more than a phone does, and a phone draws nothing at all where it does not understand something.
test('a phone can read the light of the circles', () => {
  for (const text of [shine('#a86a00'), glow('#4a5a75', 0.5), glow('#4a5a75', 0.26, '125% 58%')]) {
    const [found, ...others] = readGradient(text)
    expect(others).toEqual([])
    expect(found.colorStops.length).toBeGreaterThan(1)
    for (const { color } of found.colorStops) expect(typeof color).toBe('number')
  }
})
