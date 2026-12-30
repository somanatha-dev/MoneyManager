import { useEffect, useEffectEvent, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Note, RowItem, Tile } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { aboutDevice, deviceIcon, deviceName, type Device } from '@/domain/devices.js'
import type { ApiError } from '@/lib/api'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { InsetColors, useColors } from '@/theme/ThemeProvider'

type SureProps = { text: string; busy: boolean; no: () => void; yes: () => void }

/** Asks once more, because the other device has to sign in again. */
function Sure({ text, busy, no, yes }: SureProps) {
  const { raised } = useColors()
  return (
    <View style={[styles.sure, { backgroundColor: raised }]}>
      <InsetColors>
        <Text>{text}</Text>
        <Buttons>
          <Button grow size="small" onPress={no}>
            Keep it
          </Button>
          <Button grow size="small" tone="danger" disabled={busy} onPress={yes}>
            {busy ? 'Signing out' : 'Yes, sign out'}
          </Button>
        </Buttons>
      </InsetColors>
    </View>
  )
}

/** Where somebody is signed in, with a way to sign out a lost phone. */
export function Devices() {
  const { accounts, today, open, setToast } = useApp()
  const { devices } = accounts
  const [list, setList] = useState<Device[] | null>(null)
  const [asked, ask] = useState('')
  const { busy, message, setMessage, run } = useTask()
  // Once, when the sheet opens. A list that changes while someone reads it is no help.
  const load = useEffectEvent(() => devices.list())
  useEffect(() => {
    let here = true
    load().then(
      (found) => here && setList(found),
      (error: Error) => here && setMessage(error.message)
    )
    return () => void (here = false)
  }, [setMessage])
  const others = list?.filter(({ current }) => !current) ?? []

  const signOut = (device: Device) =>
    run(async () => {
      try {
        await devices.signOut(device)
      } catch (error) {
        // Somebody was faster, or its time had run out. It is signed out either way.
        if ((error as ApiError).status !== 404) throw error
      }
      setList((now) => now!.filter(({ id }) => id !== device.id))
      ask('')
      setToast({ message: deviceName(device) + ' is signed out.' })
    })
  const signOutOthers = () =>
    run(async () => {
      await devices.signOutOthers()
      setList((now) => now!.filter(({ current }) => current))
      ask('')
      setToast({ message: 'All other devices are signed out.' })
    })

  return (
    <Sheet title="Your devices">
      <Form>
        <Text kind="sub">
          You are signed in here right now. Sign out a phone that is lost or no longer yours. It then loses its copy of
          your entries.
        </Text>
        <Message>{message}</Message>
        {list && (
          <View>
            {list.map((device, i) => (
              <View key={device.id}>
                <RowItem
                  first={!i}
                  lead={<Tile icon={deviceIcon(device)} tone={device.current ? 'accent' : 'plain'} />}
                  title={deviceName(device)}
                  text={aboutDevice(device, today)}
                  end={
                    !device.current &&
                    asked !== device.id && (
                      <Button size="small" label={'Sign out ' + deviceName(device)} onPress={() => ask(device.id)}>
                        Sign out
                      </Button>
                    )
                  }
                />
                {asked === device.id && (
                  <Sure
                    text={`Sign out ${deviceName(device)}? It needs your password to come back.`}
                    busy={busy}
                    no={() => ask('')}
                    yes={() => signOut(device)}
                  />
                )}
              </View>
            ))}
          </View>
        )}
        {!list && !message && <Text color="muted">Looking it up</Text>}
        {others.length > 1 &&
          (asked === 'all' ? (
            <Sure
              text={`Sign out all ${others.length} others? Each needs your password to come back.`}
              busy={busy}
              no={() => ask('')}
              yes={signOutOthers}
            />
          ) : (
            <Button onPress={() => ask('all')}>Sign out all others</Button>
          ))}
        {others.length > 0 && (
          <View>
            <Note icon="shield">You don’t know one of these? Sign it out, then change your password.</Note>
            <TextButton style={styles.password} onPress={() => open('password')}>
              Change your password
            </TextButton>
          </View>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  sure: { gap: 12, marginBottom: 10, padding: 16, borderRadius: 20 },
  password: { alignSelf: 'center' },
})
