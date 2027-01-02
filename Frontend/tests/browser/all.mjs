// Runs every browser check, one file after another. Words after the command pick journeys by name.
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

for (const name of ['entries', 'bills', 'places', 'people', 'controls', 'accounts', 'looks']) {
  console.log(`\n${name}`)
  const file = fileURLToPath(new URL(`${name}.mjs`, import.meta.url))
  const { status } = spawnSync(process.execPath, [file, ...process.argv.slice(2)], { stdio: 'inherit' })
  if (status) process.exitCode = 1
}
