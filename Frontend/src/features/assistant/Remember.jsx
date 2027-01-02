import { useApp } from '../../app/context.js'
import { rememberCommand } from '../../domain/commands.js'
import { uid } from '../../domain/model.js'

/** Offers to suggest a category again for the same words. It changes nothing by itself. */
export function Remember({ pattern, cat }) {
  const { db, save } = useApp()
  const category = db.cats.find(({ id }) => id === cat)
  const message = `“${pattern}” will be suggested as ${category.name}.`
  return (
    <button
      type="button"
      className="text-button remember"
      onClick={() => save(null, message, rememberCommand({ id: uid(), words: pattern, cat }))}
    >
      Remember “{pattern}” as {category.name}
    </button>
  )
}
