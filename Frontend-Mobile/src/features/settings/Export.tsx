import { useEffect, useEffectEvent, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Chip, Chips } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Segments, Switch } from '@/components/controls'
import { DateField, Field, FieldRow, Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { canExport, exportDays, exportPeriods, exportsLeft, exportsOff, type ExportState } from '@/domain/exports.js'
import { useConnected } from '@/features/assistant/connected'
import { Promised } from '@/features/profile/PersonRow'
import { shareFile } from '@/lib/backup'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { lock } from '@/state/lock'

const formats = ['PDF', 'Excel'] as const

/** A report to print or to send. The server makes the file, and the phone's share sheet takes it from there. */
export function Export() {
  const { accounts, today } = useApp()
  const { exports: files } = accounts
  const { settings, state: ai } = useConnected()
  const periods = exportPeriods(today)
  const [chosen, choose] = useState('month')
  const [own, setOwn] = useState({ from: periods[0].from, to: periods[0].to })
  const [format, setFormat] = useState<(typeof formats)[number]>('PDF')
  const [entries, setEntries] = useState(false)
  const [state, setState] = useState<ExportState | null>(null)
  const { busy, message, setMessage, run } = useTask()
  // Once, when the sheet opens. Making a file brings the new state along.
  const look = useEffectEvent(() => files.state())
  useEffect(() => {
    let here = true
    look().then(
      (found) => here && setState(found),
      (error: Error) => here && setMessage(error.message)
    )
    return () => void (here = false)
  }, [setMessage])
  const { from, to } = periods.find(({ id }) => id === chosen) ?? own
  const isPdf = format === 'PDF'

  const make = () =>
    run(async () => {
      const made = await files.make({ from, to, format: isPdf ? 'pdf' : 'excel', entries: isPdf && entries })
      setState(made)
      try {
        await lock.outside(() => shareFile(made, 'Save or send your report'))
      } catch {
        throw new Error('The file could not be kept. Check that your phone has free space, then try again.')
      }
    })

  const off = exportsOff(state)
  if (off)
    return (
      <Sheet title="Export">
        <Promised icon="pause">{off}</Promised>
      </Sheet>
    )
  return (
    <Sheet
      title="Export"
      footer={
        <>
          <Message>{message}</Message>
          <Button
            tone="primary"
            size="large"
            icon="download"
            disabled={busy || !state || !canExport(state, { from, to })}
            onPress={make}
          >
            {busy ? 'Making the file' : 'Make the file'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">A report with every total, to print, to keep or to send to an accountant.</Text>
        <Chips style={styles.chips}>
          {[...periods, { id: 'own', name: 'Other days' }].map(({ id, name }) => (
            <Chip
              key={id}
              on={chosen === id}
              onPress={() => {
                if (id === 'own') setOwn({ from, to })
                choose(id)
                setMessage('')
              }}
            >
              {name}
            </Chip>
          ))}
        </Chips>
        {chosen === 'own' ? (
          <FieldRow>
            <Field label="From" style={styles.half}>
              <DateField label="From" short value={from} max={to} change={(day) => setOwn({ from: day, to })} />
            </Field>
            <Field label="To" style={styles.half}>
              <DateField
                label="To"
                short
                value={to}
                min={from}
                max={today}
                change={(day) => setOwn({ from, to: day })}
              />
            </Field>
          </FieldRow>
        ) : (
          <Text kind="sub">{exportDays({ from, to })}</Text>
        )}
        <Segments label="Kind of file" values={formats} value={format} select={setFormat} />
        {isPdf ? (
          <View style={styles.choice}>
            <View style={styles.half}>
              <Text>Every entry too</Text>
              <Text kind="sub">A few pages more, with each note</Text>
            </View>
            <Switch on={entries} label="Every entry too" change={() => setEntries(!entries)} />
          </View>
        ) : (
          <Text kind="sub">
            Seven sheets, also with every entry. The amounts are numbers, so you can go on working with them.
          </Text>
        )}
        {state && <Text kind="sub">{exportsLeft(state, { from, to })}</Text>}
        {ai !== 'switched' && (
          <Note icon="spark">
            {settings.on && settings.cloud
              ? 'AI writes what stands out. It gets your totals and never your entries.'
              : 'With AI switched on under Assistant, the report explains more and has ideas for saving.'}
          </Note>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap' },
  half: { flex: 1, minWidth: 0 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14 },
})
