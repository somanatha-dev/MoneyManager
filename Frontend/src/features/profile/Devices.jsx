import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { aboutDevice, deviceIcon, deviceName, endedText, endQuestion, endWords } from '../../domain/devices.js'
import { Sure } from './Sure.jsx'

const words = ['Yes, sign out', 'Signing out']

/** Where somebody is signed in, with a way to sign out a lost phone. */
export function Devices() {
  const { accounts, today, open, setToast } = useApp()
  const { devices } = accounts
  const [list, setList] = useState(null)
  const [asked, ask] = useState('')
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => {
    let here = true
    devices.list().then(
      (found) => here && setList(found),
      (error) => here && setMessage(error.message)
    )
    return () => void (here = false)
    // Once, when the sheet opens. A list that changes while someone reads it is no help.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const others = list?.filter(({ current }) => !current) ?? []

  const signOut = (device) =>
    run(async () => {
      try {
        await devices.signOut(device)
      } catch (error) {
        // Somebody was faster, or its time had run out. It is signed out either way.
        if (error.status !== 404) throw error
      }
      setList((now) => now.filter(({ id }) => id !== device.id))
      ask('')
      setToast({ message: endedText(device) })
    })
  const signOutOthers = () =>
    run(async () => {
      await devices.signOutOthers()
      setList((now) => now.filter(({ current }) => current))
      ask('')
      setToast({ message: 'All other devices are signed out.' })
    })

  return (
    <div className="form">
      <p className="sub">
        You are signed in here right now. Sign out a phone that is lost or no longer yours. It then loses its copy of
        your entries.
      </p>
      <FormError>{message}</FormError>
      {list && (
        <div>
          {list.map((device) => (
            <div key={device.id}>
              <div className="row">
                <span className={'tile' + (device.current ? ' accent' : '')}>
                  <Icon name={deviceIcon(device)} />
                </span>
                <span className="row-text">
                  <strong>{deviceName(device)}</strong>
                  <small>{aboutDevice(device, today)}</small>
                </span>
                {!device.current && asked !== device.id && (
                  <button
                    type="button"
                    className="btn small"
                    aria-label={endWords(device)[0] + ' ' + deviceName(device)}
                    onClick={() => ask(device.id)}
                  >
                    {endWords(device)[0]}
                  </button>
                )}
              </div>
              {asked === device.id && (
                <Sure
                  text={endQuestion(device)}
                  words={endWords(device).slice(1)}
                  {...{ busy, no: () => ask(''), yes: () => signOut(device) }}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {!list && !message && <p role="status">Looking it up</p>}
      {others.length > 1 &&
        (asked === 'all' ? (
          <Sure
            text={`Sign out all ${others.length} others? Each needs your password to come back.`}
            {...{ words, busy, no: () => ask(''), yes: signOutOthers }}
          />
        ) : (
          <button type="button" className="btn" onClick={() => ask('all')}>
            Sign out all others
          </button>
        ))}
      {others.length > 0 && (
        <p className="note">
          <Icon name="shield" size={18} />
          <span>
            You don’t know one of these? Sign it out, then{' '}
            <button type="button" className="text-link" onClick={() => open('password')}>
              change your password
            </button>
            .
          </span>
        </p>
      )}
    </div>
  )
}
