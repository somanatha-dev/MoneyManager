import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const styles = read('src/styles/index.css')
const sheets = [...styles.matchAll(/'\.\/(.*?)'/g)].map(([, path]) => ({
  path,
  css: read('src/styles/' + path),
}))
const themeCss = (name) => sheets.find((s) => s.path === `themes/${name}.css`).css
// Tokens at the top of a theme block, before any surface override.
const root = (css) => css.slice(css.indexOf('{') + 1, css.search(/\n {2}\.[a-z]/))
const names = (css) => new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map(([, name]) => name))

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

test('every token used by the shared layout exists in both themes', () => {
  const shared = names(themeCss('shared'))
  const [light, dark] = ['light', 'dark'].map((name) => names(root(themeCss(name))))
  const layout = sheets.filter((s) => !s.path.startsWith('themes/')).map((s) => s.css)
  const local = names(layout.join('\n'))
  const used = new Set([...layout.join('\n').matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name))
  const missing = [...used].filter(
    (name) => !shared.has(name) && !local.has(name) && !(light.has(name) && dark.has(name))
  )
  // Chart coordinates are set inline by the pace chart. Panel tokens are set on each surface.
  assert.deepEqual(missing.filter((n) => !['--mx', '--my', '--cell', '--intensity', '--panel-fill', '--panel-shadow'].includes(n)), [])
})

test('layout files stay theme-neutral', () => {
  for (const { path, css } of sheets.filter((s) => !s.path.startsWith('themes/')))
    assert.doesNotMatch(css, /data-theme='(dark|light)'/, path)
})

test('light text colours keep readable contrast', () => {
  const css = root(themeCss('light'))
  const value = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{3,6});`))[1]
  for (const name of ['text', 'muted', 'link', 'good', 'warning', 'danger', 'accent-strong'])
    for (const ground of ['#ffffff', value('cloud'), value('ice')])
      assert.ok(contrast(value(name), ground) >= 4.5, `${name} on ${ground}`)
  for (const name of ['on-blue', 'on-blue-muted'])
    for (const ground of [value('navy'), value('ocean')])
      assert.ok(contrast(value(name), ground) >= 4.5, `${name} on ${ground}`)
})

test('the first paint restores the theme from the same preference key as the app', () => {
  const html = read('index.html')
  const prefix = read('src/domain/storage.js').match(/prefix = '([^']+)'/)[1]
  assert.ok(html.includes(`'${prefix}preferences'`))
  assert.ok(html.indexOf('dataset.theme') < html.indexOf('type="module"'))
})
