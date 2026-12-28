import { palette } from '@/theme/palette'

type Tree = { [name: string]: unknown }
// Lists may differ in length, such as the steps of a gradient.
const shape = (value: unknown): unknown =>
  Array.isArray(value)
    ? 'list'
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value as Tree).map(([name, inner]) => [name, shape(inner)]))
      : typeof value
const schemes = ['light', 'dark'] as const
const surfaces = schemes.flatMap((scheme) =>
  (['page', 'standout'] as const).map((on) => ({ name: `${scheme} ${on}`, c: palette[scheme][on] }))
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
