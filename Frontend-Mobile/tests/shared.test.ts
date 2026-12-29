import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// The website and this app use the same money maths, so both show the same figures and can share one backend.
// These files are copies. Change them in Frontend first, then copy them here.
const web = join(__dirname, '../../Frontend/src')
const here = join(__dirname, '../src')
/** The made-up person that both apps are tested with. */
const fixture = '../tests/fixtures/ledger.js'
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const scripts = (folder: string) => readdirSync(folder).filter((name) => name.endsWith('.js'))

const files = [
  ...scripts(join(here, 'domain')).map((name) => 'domain/' + name),
  'components/glyphs.js',
  ...scripts(join(here, 'features/assistant')).map((name) => 'features/assistant/' + name),
  fixture,
]

const describeWithWeb = existsSync(web) ? describe : describe.skip
describeWithWeb('files shared with the website', () => {
  test.each(files)('%s is the same', (path) => {
    expect(read(join(here, path))).toBe(read(join(web, path)))
  })
  test('no part of the money maths is missing', () => {
    expect(scripts(join(here, 'domain'))).toEqual(scripts(join(web, 'domain')))
  })
  test.each(files)('%s has its types described', (path) => {
    expect(existsSync(join(here, path.replace(/\.js$/, '.d.ts')))).toBe(true)
  })
})
