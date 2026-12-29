import { useState } from 'react'
import { Button, Buttons } from '@/components/buttons'
import { Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName, keptFor } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { usePerson } from './usePerson'

export function RemovePerson({ id }: { id: string }) {
  const { accounts, close, setToast } = useApp()
  const person = usePerson(id)
  const name = firstName(person.name)
  // The person can be deleted by the button here, which must not turn it into the next question.
  const [forGood] = useState(!!person.erasedOn)
  const { busy, message, run } = useTask()
  const undo = () =>
    void accounts.bringBack(person).then(
      () => setToast({ message: name + '’s account is back.' }),
      (error: Error) => setToast({ message: error.message, problem: true })
    )
  const remove = () =>
    run(async () => {
      if (forGood) await accounts.erase(person)
      else await accounts.remove(person)
      setToast(forGood ? { message: 'Everything is erased.' } : { message: name + '’s account is deleted.', undo })
      close(2)
    })
  return (
    <Sheet
      title={forGood ? 'Erase for good?' : 'Delete account?'}
      footer={
        <>
          <Message>{message}</Message>
          <Buttons>
            <Button size="large" grow onPress={() => close()}>
              Keep it
            </Button>
            <Button size="large" grow tone="danger" disabled={busy} onPress={remove}>
              {forGood ? 'Erase for good' : 'Delete account'}
            </Button>
          </Buttons>
        </>
      }
    >
      <Text color="muted">
        {forGood
          ? `This erases ${name}’s account and every entry in it, now and for good. Nobody can bring it back.`
          : `${name} is signed out and can’t sign in any more. You can restore the account for ${keptFor} days. After that it is erased with everything in it.`}
      </Text>
    </Sheet>
  )
}
