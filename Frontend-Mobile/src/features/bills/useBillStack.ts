import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'react-native-reanimated'
import { feel } from '@/lib/haptics'
import type { BillCard } from '@/types'

type Flight = { card: BillCard; phase: 'stamp' | 'lift' }
export type BillStackState = ReturnType<typeof useBillStack>

/**
 * Keeps the order of the stack. A card that was skipped, paid or paused leaves the front, turns in
 * the air for a moment and slides in behind the others. Undo brings it straight back.
 */
export function useBillStack(cards: BillCard[]) {
  const still = useReducedMotion()
  const [order, setOrder] = useState<string[]>([])
  const [moved, setMoved] = useState<{ group: string; key: string } | null>(null)
  const [flight, setFlight] = useState<Flight | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [])

  const known = order.map((group) => cards.find((card) => card.group === group)).filter((card) => !!card)
  let list = [...known, ...cards.filter((card) => !known.includes(card))]
  const undone = moved && list.find((card) => card.group === moved.group && card.key === moved.key)
  if (undone && !flight) list = [undone, ...list.filter((card) => card !== undone)]

  const sendBack = (group: string) => {
    const groups = list.map((card) => card.group).filter((item) => item !== group)
    setOrder([...groups, group])
  }
  /** The change is already saved when a card takes off, so leaving the screen loses nothing. */
  function fly(card: BillCard, stamped = false) {
    setMoved({ group: card.group, key: card.key })
    if (still) return sendBack(card.group)
    const lift = () => {
      setFlight({ card, phase: 'lift' })
      timers.current.push(
        setTimeout(() => {
          setFlight(null)
          sendBack(card.group)
        }, 340)
      )
    }
    if (!stamped) return lift()
    setFlight({ card, phase: 'stamp' })
    timers.current.push(setTimeout(lift, 900))
  }
  /** Turns the stack until this bill is in front. */
  function bring(group: string) {
    if (flight || list[0]?.group === group) return
    feel.select()
    const groups = list.map((card) => card.group)
    const at = groups.indexOf(group)
    setMoved(null)
    setOrder([...groups.slice(at), ...groups.slice(0, at)])
  }
  // While a card is in the air it still shows the date that was just skipped or paid.
  const shown = flight ? [flight.card, ...list.filter((card) => card.group !== flight.card.group)] : list
  return { list: shown, phase: flight?.phase, busy: !!flight, fly, bring }
}
