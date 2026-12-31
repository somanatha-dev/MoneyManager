import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { bytesOf, type ExportFile } from '@/domain/exports.js'
import { isLedger, migrateLedger } from '@/domain/storage.js'
import type { LedgerData } from '@/types'

/** The same file the website saves, so a backup made on one opens on the other. */
export const backupText = (ledger: LedgerData, saved: string) =>
  JSON.stringify({ app: 'MoneyManager', saved, ledger }, null, 2)

/** Reads the text of a backup. Older files hold only the ledger itself. */
export function readBackup(text: string): LedgerData {
  const content = JSON.parse(text)
  const ledger = content?.ledger || content
  if (!isLedger(ledger)) throw Error('Not a ledger')
  return migrateLedger(ledger)
}

function discard(file: File) {
  try {
    file.delete()
  } catch {}
}

const started = 'moneymanager-'
/** Removes the files that were made for sharing. They hold every entry, and whoever wanted one has their own copy. */
export function clearBackups() {
  try {
    for (const item of Paths.cache.list()) if (item instanceof File && item.name.startsWith(started)) item.delete()
  } catch {}
}

/** Opens the phone's share sheet, where the file can be kept or sent. */
export async function shareBackup(ledger: LedgerData, today: string) {
  clearBackups()
  const file = new File(Paths.cache, started + today + '.json')
  file.create({ overwrite: true })
  await file.write(backupText(ledger, today))
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save your backup',
  })
}

/** Apple has names of its own for kinds of files. */
const appleTypes: Record<string, string> = {
  pdf: 'com.adobe.pdf',
  xlsx: 'org.openxmlformats.spreadsheetml.sheet',
}
/** The same for a report that the server has made. Its name begins like that of a backup, so it is cleared away as well. */
export async function shareFile({ name, type, file: content }: ExportFile, dialogTitle: string) {
  clearBackups()
  const file = new File(Paths.cache, started + name.replace(/^moneymanager-|[^\w.-]/g, ''))
  file.create({ overwrite: true })
  await file.write(bytesOf(content))
  await Sharing.shareAsync(file.uri, { mimeType: type, UTI: appleTypes[name.split('.').at(-1)!], dialogTitle })
}

/** The server takes no more than this. A backup of many years is far smaller. */
const largest = 40 * 1024 * 1024

/** The text of the file the person chose, or null when they changed their mind. */
export async function chooseBackup() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
  })
  if (result.canceled) return null
  const { uri, size = 0 } = result.assets[0]
  const file = new File(uri)
  try {
    // Opening a huge file by mistake would stop the app.
    if (size > largest) throw Error('Too large')
    return await file.text()
  } finally {
    // What was read is a copy that the phone made for the app. It holds every entry too, so it goes again.
    if (uri.includes('/DocumentPicker/')) discard(file)
  }
}
