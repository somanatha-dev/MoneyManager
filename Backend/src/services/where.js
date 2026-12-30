// Where a line of the finished website or phone app was before it was squeezed together. "index-BqX1.js:12:3456" says
// nothing, "features/reports/Reports.jsx:120" does. Used here for the website, and by ops/where.js for the phone app.
const { SourceMap } = require('node:module')
const { readFile } = require('node:fs/promises')
const path = require('node:path')

const dist = path.resolve(__dirname, '../../../Frontend/dist/assets')

/** The shortest name that is still clear. */
const nameOf = (source) =>
  source
    .replace(/^.*node_modules\//, '')
    .replace(/^.*?\bsrc\//, '')
    .replace(/^(?:\.\.?\/)+/, '')
    .slice(-90)

/**
 * `mapFor` gives the content of the map that belongs to a file, or nothing. Browsers count the letters of a line from 1,
 * and phones from 0.
 */
async function translate(place, mapFor, firstColumn = 1) {
  const maps = new Map()
  const found = []
  for (const step of place) {
    const [, by, file, line, column] = /^(?:(\S+) \()?([^\s():]+):(\d+):(\d+)\)?$/.exec(step) ?? []
    if (file && !maps.has(file)) {
      const content = await mapFor(file).catch(() => null)
      maps.set(file, content && new SourceMap(JSON.parse(content)))
    }
    const { originalSource, originalLine } = maps.get(file)?.findEntry(line - 1, column - firstColumn) ?? {}
    if (!originalSource) found.push(step)
    else {
      const at = `${nameOf(originalSource)}:${originalLine + 1}`
      // Names are squeezed as well, down to a letter or three. Those say nothing.
      found.push(by?.length > 3 ? `${by} (${at})` : at)
    }
  }
  return found
}
/** For the website that this server gives out. A page that was opened before the last change stays as it is. */
const readable = (place) =>
  translate(place, (file) => readFile(path.join(dist, path.basename(file) + '.map'), 'utf8')).catch(
    () => place
  )

module.exports = { readable, translate }
