import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import { fresh, label } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { chooseBackup, readBackup, shareBackup } from '@/lib/backup'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { lock } from '@/state/lock'
import { onThisPhone } from '@/state/store'
import { useColors } from '@/theme/ThemeProvider'
import type { LedgerData } from '@/types'

/** What takes the place of the ledger. An empty one is `from` nowhere. */
type Found = { ledger: LedgerData; from?: string }

const count = (ledger: LedgerData) => entryCount(ledger.rows.length)

export function Backup() {
  const { db, today, restore, close, started } = useApp()
  const [onPhone] = useState(onThisPhone)
  const c = useColors()
  const [found, setFound] = useState<Found | null>(null)
  const { busy, message, setMessage, run } = useTask()

  async function keep() {
    setMessage('')
    try {
      await lock.outside(() => shareBackup(db, today))
    } catch {
      setMessage('The file could not be made. Check that your phone has free space.')
    }
  }
  async function choose() {
    setMessage('')
    setFound(null)
    try {
      const text = await lock.outside(chooseBackup)
      if (text !== null) setFound({ ledger: readBackup(text), from: 'This file' })
    } catch {
      setMessage('That file is not a MoneyManager backup. Nothing was changed.')
    }
  }
  function describe({ ledger, from }: Found) {
    if (!from)
      return `This erases your ${count(db)}, bills, goals and plans, here and in your account. Then you start from nothing.`
    const since = label(ledger.start, { day: 'numeric', month: 'short', year: 'numeric' })
    const after = started ? `It replaces the ${count(db)} here now.` : 'It becomes the start of your account.'
    return `${from} has ${count(ledger)} since ${since}. ${after}`
  }

  async function replace() {
    const { ledger, from } = found!
    await restore(ledger, from ? undefined : 'Everything is erased. You start from nothing.')
    close(99)
  }

  return (
    <Sheet title="Backup">
      <Form>
        <Text color="muted">The file holds every entry, bill and plan of your account. Keep it somewhere private.</Text>
        {started && (
          <Button tone="primary" size="large" icon="download" onPress={keep}>
            {`Save a file (${count(db)})`}
          </Button>
        )}
        <Button size="large" icon="in" disabled={busy} onPress={choose}>
          Restore from a file
        </Button>
        {onPhone && (
          <Button
            size="large"
            icon="phone"
            disabled={busy}
            onPress={() => setFound({ ledger: onPhone, from: 'What is only on this phone' })}
          >
            Bring in what is on this phone
          </Button>
        )}
        {found && (
          <View style={[styles.found, { backgroundColor: c.warnSoft }]}>
            <Text color="warn">{describe(found)}</Text>
            <Button tone={started ? 'danger' : 'primary'} disabled={busy} onPress={() => run(replace)}>
              {busy ? 'Working on it' : !found.from ? 'Erase everything' : started ? 'Replace' : 'Use it'}
            </Button>
            {busy && !!found.from && (
              <Text kind="sub" color="warn">
                Every entry is checked first. A few years of them can take a minute.
              </Text>
            )}
          </View>
        )}
        <Message>{message}</Message>
        {started && !found && (
          <TextButton
            style={styles.again}
            disabled={busy}
            onPress={() => setFound({ ledger: migrateLedger(fresh(today)) })}
          >
            Erase everything and start again
          </TextButton>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  found: { gap: 12, padding: 16, borderRadius: 22 },
  again: { alignSelf: 'center' },
})
