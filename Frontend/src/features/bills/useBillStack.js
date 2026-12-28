import { useEffect, useRef, useState } from 'react'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Keeps the order of the stack. A card that was skipped, paid or paused leaves the front, turns in
// the air for a moment and slides in behind the others. Undo brings it straight back.
export function useBillStack(cards) {
  const [order, setOrder] = useState([])
  const [moved, setMoved] = useState(null)
  const [flight, setFlight] = useState(null)
  const timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const known = order.map((group) => cards.find((card) => card.group === group)).filter(Boolean)
  let list = [...known, ...cards.filter((card) => !known.includes(card))]
  const undone = moved && list.find((card) => card.group === moved.group && card.key === moved.key)
  if (undone && !flight) list = [undone, ...list.filter((card) => card !== undone)]

  const sendBack = (group) => {
    const groups = list.map((card) => card.group).filter((item) => item !== group)
    setOrder([...groups, group])
  }
  // The change is already saved when a card takes off, so leaving the page loses nothing.
  function fly(card, stamped = false) {
    setMoved({ group: card.group, key: card.key })
    if (still()) return sendBack(card.group)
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
  function bring(group) {
    if (flight || list[0]?.group === group) return
    const groups = list.map((card) => card.group)
    const at = groups.indexOf(group)
    setMoved(null)
    setOrder([...groups.slice(at), ...groups.slice(0, at)])
  }
  // While a card is in the air it still shows the date that was just skipped or paid.
  const shown = flight ? [flight.card, ...list.filter((card) => card.group !== flight.card.group)] : list
  return { list: shown, phase: flight?.phase, busy: !!flight, fly, bring }
}
