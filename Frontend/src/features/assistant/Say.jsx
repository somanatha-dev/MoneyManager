import { useApp } from '../../app/context.js'

/** Words with amounts in between. The amounts are covered like all others. */
export function Say({ parts }) {
  const { fmt } = useApp()
  return (parts || []).map((part, i) => (typeof part === 'string' ? part : <b key={i}>{fmt(part.money, part.sign)}</b>))
}
