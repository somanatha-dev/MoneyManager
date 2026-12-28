import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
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

/** Opens the phone's share sheet, where the file can be kept or sent. */
export async function shareBackup(ledger: LedgerData, today: string) {
  const file = new File(Paths.cache, `moneymanager-${today}.json`)
  file.create({ overwrite: true })
  await file.write(backupText(ledger, today))
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save your backup',
  })
}

/** The text of the file the person chose, or null when they changed their mind. */
export async function chooseBackup() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
  })
  if (result.canceled) return null
  return new File(result.assets[0].uri).text()
}
