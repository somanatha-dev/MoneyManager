import { useState } from 'react'
import { Linking, View } from 'react-native'
import { reminderCommand } from '@/domain/commands.js'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Field, Form, Message, TimeField } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { allowReminders, canRemind } from '@/lib/reminders'
import { useApp } from '@/state/app'

export function Reminder() {
  const { db, today, demo, prefs, changePrefs, open, save, close, error } = useApp()
  const [time, setTime] = useState(db.reminder)
  const [enabled, setEnabled] = useState(db.enabled)
  const [notify, setNotify] = useState(!!prefs.notify)
  const [blocked, setBlocked] = useState(false)
  // Sample data never sends real notifications.
  const offered = canRemind && !demo

  async function toggleNotify() {
    setBlocked(false)
    if (notify) return setNotify(false)
    const allowed = await allowReminders().catch(() => false)
    setNotify(allowed)
    setBlocked(!allowed)
  }
  function submit() {
    const next = { ...db, reminder: time, enabled }
    if (!save(next, 'Nightly review saved.', reminderCommand(next))) return
    if (offered && notify !== !!prefs.notify) changePrefs({ notify })
    close()
  }

  return (
    <Sheet
      title="Nightly review"
      footer={
        <>
          <Message>{error}</Message>
          <Buttons>
            <Button grow onPress={() => open('review', { date: today, preview: true })}>
              See how it looks
            </Button>
            <Button grow tone="primary" onPress={submit}>
              Save
            </Button>
          </Buttons>
        </>
      }
    >
      <Form>
        <View>
          <RowItem
            first
            title="Ask me every night"
            text="Is anything missing from today?"
            end={<Switch on={enabled} label="Ask me every night" change={() => setEnabled(!enabled)} />}
          />
          {offered && enabled && (
            <RowItem
              title="Send a notification"
              text="Reaches you when the app is closed"
              end={<Switch on={notify} label="Send a notification" change={toggleNotify} />}
            />
          )}
        </View>
        {blocked && (
          <View>
            <Message tone="warn">Your phone is blocking notifications from MoneyManager.</Message>
            <TextButton onPress={() => Linking.openSettings()}>Open phone settings</TextButton>
          </View>
        )}
        <Field label="Time (IST)">
          <TimeField label="Time" value={time} change={setTime} />
        </Field>
        {!(offered && enabled && notify) && (
          <Text color="muted">
            {demo
              ? 'It shows while MoneyManager is open. Your own workspace can also send a notification.'
              : 'It shows while MoneyManager is open.'}
          </Text>
        )}
      </Form>
    </Sheet>
  )
}
