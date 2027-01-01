import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const styles = read('src/styles/index.css')
const sheets = [...styles.matchAll(/'\.\/(.*?)'/g)].map(([, path]) => ({
  path,
  css: read('src/styles/' + path),
}))
const code = readdirSync(new URL('../src/', import.meta.url), { recursive: true })
  .filter((path) => /\.jsx?$/.test(path))
  .map((path) => read('src/' + path.replaceAll('\\', '/')))
  .join('\n')
const themeCss = (name) => sheets.find((s) => s.path === `themes/${name}.css`).css
const layout = sheets.filter((s) => !s.path.startsWith('themes/'))
// The page tokens come first. The blocks after them re-colour one kind of surface.
const blocks = (name) =>
  [...themeCss(name).matchAll(/:root\[data-theme='\w+'\]([^{]*)\{([^}]*)\}/g)].map(([, on, css]) => ({
    on: on.trim(),
    css,
  }))
const tokens = (css) => new Map([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]))
const themes = ['light', 'dark']
/** The colours of the super admin page lie over those of a theme, on the page and on one kind of surface. */
const control = [
  ...themeCss('control').matchAll(/:root\[data-side='control'\]\[data-theme='(\w+)'\]([^{]*)\{([^}]*)\}/g),
].map(([, theme, on, css]) => ({ theme, on: on.trim(), css }))

function luminance(hex) {
  const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('both themes define the same tokens on the same surfaces', () => {
  const [light, dark] = themes.map((name) => blocks(name).map(({ on, css }) => [on, [...tokens(css).keys()].sort()]))
  assert.deepEqual(new Map(light).get(''), new Map(dark).get(''))
  assert.ok(light.length > 1 && dark.length > 1)
})

test('every token used by the shared layout is defined', () => {
  const css = layout.map((s) => s.css).join('\n')
  const known = new Set([...tokens(css).keys(), ...themes.flatMap((name) => [...tokens(blocks(name)[0].css).keys()])])
  // These are set on the element by a component, such as a chart height or a position.
  const inline = new Set([...code.matchAll(/'(--[\w-]+)'/g)].map(([, name]) => name))
  const missing = [...css.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name)
  assert.deepEqual(
    [...new Set(missing)].filter((name) => !known.has(name) && !inline.has(name)),
    []
  )
})

test('layout files stay theme-neutral', () => {
  for (const { path, css } of layout) assert.doesNotMatch(css, /data-theme='(dark|light)'/, path)
})

const pairs = [
  ['ink', 'canvas sheet raised raised-2'],
  ['muted', 'canvas sheet raised'],
  ['accent-text', 'sheet accent-soft'],
  ['good', 'sheet good-soft'],
  ['warn', 'sheet warn-soft'],
  ['danger', 'sheet danger-soft'],
  ['hero-ink', 'hero-solid'],
  ['hero-muted', 'hero-solid'],
  ['on-action', 'action'],
  ['on-select', 'select'],
  ['nbtn-i', 'nbtn'],
  ...['dining', 'car', 'veg', 'fruit', 'rent', 'n1', 'n2', 'n3', 'n4'].map((c) => ['c-' + c, `c-${c}-s`]),
  ...[0, 1, 2, 3, 4].map((n) => ['heat-i' + n, 'heat-' + n]),
]
function isReadable(all, place) {
  for (const [text, grounds] of pairs)
    for (const ground of grounds.split(' ')) {
      const [a, b] = [all.get('--' + text), all.get('--' + ground)]
      // Gradients and see-through colours are checked in the browser journeys.
      if (![a, b].every((value) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(value))) continue
      assert.ok(contrast(a, b) >= 4.5, `${place} ${text} on ${ground}: ${contrast(a, b).toFixed(2)}`)
    }
  // The knob of a switch is a shape, not text.
  assert.ok(contrast(all.get('--on-accent'), all.get('--accent')) >= 3, `${place} switch`)
}

test('text colours keep readable contrast on every surface', () => {
  for (const theme of themes) {
    const base = tokens(blocks(theme)[0].css)
    for (const { on, css } of blocks(theme)) isReadable(new Map([...base, ...tokens(css)]), `${theme} ${on}`)
  }
})

test('the super admin page has colours of its own, for things that both themes have', () => {
  assert.deepEqual(new Set(control.map(({ theme }) => theme)), new Set(themes))
  for (const { theme, on, css } of control) {
    const base = blocks(theme)
    const own = tokens(css)
    const page = tokens(control.find((x) => x.theme === theme && !x.on).css)
    for (const name of own.keys()) assert.ok(tokens(base[0].css).has(name), `${theme} ${name}`)
    const under = base.find((block) => block.on === on)
    // The browser reads them in this order, because a longer rule wins.
    isReadable(new Map([...tokens(base[0].css), ...page, ...tokens(under.css), ...own]), `control ${theme} ${on}`)
    if (!on)
      for (const name of ['--canvas', '--accent', '--hero'])
        assert.notEqual(own.get(name), tokens(base[0].css).get(name))
  }
})

test('the first paint restores the theme from the same preference key as the app', () => {
  const html = read('index.html')
  const prefix = read('src/domain/storage.js').match(/prefix = '([^']+)'/)[1]
  assert.ok(html.includes(`'${prefix}preferences'`))
  assert.ok(html.indexOf('dataset.theme') < html.indexOf('type="module"'))
})
