import { TextButton } from '@/components/buttons'
import { rememberCommand } from '@/domain/commands.js'
import { uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useChange } from './useChange'

/** Offers to suggest a category again for the same words. It changes nothing by itself. */
export function Remember({ pattern, cat }: { pattern: string; cat: string }) {
  const { db } = useApp()
  const change = useChange()
  const name = db.cats.find(({ id }) => id === cat)?.name
  return (
    <TextButton
      onPress={() =>
        change(rememberCommand({ id: uid(), words: pattern, cat }), `“${pattern}” will be suggested as ${name}.`)
      }
    >
      {`Remember “${pattern}” as ${name}`}
    </TextButton>
  )
}
