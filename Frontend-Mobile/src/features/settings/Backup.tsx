import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { label } from '@/domain/model.js'
import { chooseBackup, readBackup, shareBackup } from '@/lib/backup'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { LedgerData } from '@/types'

const count = (ledger: LedgerData) => (ledger.rows.length === 1 ? '1 entry' : ledger.rows.length + ' entries')

export function Backup() {
  const { db, today, restore, close, accounts, started, onPhone } = useApp()
  const c = useColors()
  const [found, setFound] = useState<{ ledger: LedgerData; from: string } | null>(null)
  const { busy, message, setMessage, run } = useTask()

  async function keep() {
    setMessage('')
    try {
      await shareBackup(db, today)
    } catch {
      setMessage('The file could not be made. Check that your phone has free space.')
    }
  }
  async function choose() {
    setMessage('')
    setFound(null)
    try {
      const text = await chooseBackup()
      if (text !== null) setFound({ ledger: readBackup(text), from: 'This file' })
    } catch {
      setMessage('That file is not a MoneyManager backup. Nothing was changed.')
    }
  }
  function describe({ ledger, from }: NonNullable<typeof found>) {
    const since = label(ledger.start, { day: 'numeric', month: 'short', year: 'numeric' })
    const after = started ? `It replaces the ${count(db)} here now.` : 'It becomes the start of your account.'
    return `${from} has ${count(ledger)} since ${since}. ${after}`
  }

  return (
    <Sheet title="Backup">
      <Form>
        <Text color="muted">The file holds every entry, bill and plan you see here. Keep it somewhere private.</Text>
        {started && (
          <Button tone="primary" size="large" icon="download" onPress={keep}>
            {`Save a file (${count(db)})`}
          </Button>
        )}
        <Button size="large" icon="in" disabled={busy} onPress={choose}>
          Restore from a file
        </Button>
        {accounts.real && onPhone && (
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
            <Button
              tone={started ? 'danger' : 'primary'}
              disabled={busy}
              onPress={() => run(() => restore(found.ledger).then(() => close(99)))}
            >
              {busy ? 'Working on it' : started ? 'Replace' : 'Use it'}
            </Button>
            {busy && accounts.real && (
              <Text kind="sub" color="warn">
                Every entry is checked first. A few years of them can take a minute.
              </Text>
            )}
          </View>
        )}
        <Message>{message}</Message>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({ found: { gap: 12, padding: 16, borderRadius: 22 } })
