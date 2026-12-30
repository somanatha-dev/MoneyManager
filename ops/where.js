// Finds out where in the code a phone's error report comes from. Phones run a finished file, and only its map knows what
// each part of it was before. In the app: Profile → Error reports → a report → Copy. Then, in the main folder:
//
//   Get-Clipboard | node ops/where.js C:\Users\you\Downloads\maps-12
//
// The folder is the one with the map of that version, see DEPLOY.md, Error reports. Reports of the website need none of
// this, because the server translates them by itself.
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs')
const path = require('node:path')
const { translate } = require('../Backend/src/services/where')

/** Words for the person. Nothing else went wrong. */
const stop = (message) => Object.assign(Error(message), { public: true })

/** The map itself, or the only one in a folder. */
function mapIn(place) {
  if (!place || !existsSync(place))
    throw stop('Say where the map is: a file that ends in .map, or its folder.')
  if (!statSync(place).isDirectory()) return place
  const maps = readdirSync(place, { recursive: true }).filter((name) => name.endsWith('.map'))
  if (maps.length !== 1)
    throw stop(`There are ${maps.length} maps in that folder. Name the one of this version.`)
  return path.join(place, maps[0])
}

/** The report with the real places. Everything else in it stays. */
async function locate(report, file) {
  const map = readFileSync(file, 'utf8')
  const lines = report.replace(/^\uFEFF/, '').split(/\r?\n/)
  const found = await Promise.all(
    lines.map(async (line) => {
      const step = /^\s*at (.+)$/.exec(line)?.[1]
      return step ? '  at ' + (await translate([step], async () => map, 0))[0] : line
    })
  )
  return found.join('\n')
}

if (require.main === module)
  Promise.resolve()
    .then(async () => {
      const file = mapIn(process.argv[2])
      if (process.stdin.isTTY)
        throw stop('Copy the report first, then run: Get-Clipboard | node ops/where.js <folder>')
      console.log(await locate(readFileSync(0, 'utf8'), file))
    })
    .catch((error) => {
      process.exitCode = 1
      console.error(error.public ? error.message : 'That did not work: ' + error.message)
    })
module.exports = { locate, mapIn }
