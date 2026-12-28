import { billCommand, occurrenceCommand } from '../../domain/commands.js'
import { useRef } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { billIcon } from '../../domain/billCards.js'
import { amend, cadence, relative, retire } from '../../domain/bills.js'
import { label } from '../../domain/model.js'

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1)

function BillCard({ card, index, phase, onPay, onResume, onFront }) {
  const { fmt, today } = useApp()
  const { b, item, paused, tone } = card
  const front = index === 0
  const refill = b.interval === null
  const flying = front && phase
  const amount = item ? item.amount : b.amount
  const action = paused && !item ? ['play', 'Resume'] : refill ? ['drop', 'Record a refill'] : ['check', 'Mark as paid']
  return (
    <article
      className="bill-card"
      data-tone={paused ? 'paused' : tone}
      data-phase={flying || undefined}
      style={{ '--pos': Math.min(index, 3) }}
      data-back={!front || undefined}
      aria-hidden={!front}
      onClick={front ? undefined : onFront}
    >
      <div className="between">
        <span className="bill-chip">
          <Icon name={billIcon(b)} size={26} weight={2} />
        </span>
        {phase === 'stamp' && front ? (
          <span className="stamp">Paid</span>
        ) : (
          <span className="tag">
            {paused && <Icon name="pause" size={14} weight={2.4} />}
            {paused ? 'Paused' : item ? relative(item.due, today) : 'When needed'}
          </span>
        )}
      </div>
      <h2>{b.name}</h2>
      <p>
        {item
          ? `${label(item.due, { weekday: 'short', day: 'numeric', month: 'short' })}, ${lower(cadence(b.interval))}`
          : paused
            ? 'Nothing due while paused'
            : 'No due date'}
      </p>
      <strong data-text={amount ? undefined : ''}>
        {amount ? fmt(amount) : 'No price yet'}
        {item?.estimate && amount ? <small>estimate</small> : null}
      </strong>
      <button
        type="button"
        className="btn"
        disabled={!!flying}
        onClick={() => (paused && !item ? onResume(card) : onPay(card))}
      >
        <Icon name={action[0]} size={20} weight={2.3} />
        {action[1]}
      </button>
    </article>
  )
}

function SideButton({ icon, name, strong, ...props }) {
  return (
    <button type="button" className="side-button" {...props}>
      <span className={strong ? 'strong' : undefined}>
        <Icon name={icon} size={20} weight={2} />
      </span>
      {name}
    </button>
  )
}

export function BillStack({ stack }) {
  const { db, today, open, save } = useApp()
  const { list, phase, busy, fly, bring } = stack
  const start = useRef(null)
  const swiped = useRef(false)
  const front = list[0]

  if (!front)
    return (
      <button type="button" className="first-bill" onClick={() => open('addBill')}>
        <span className="bill-chip">
          <Icon name="plus" size={26} />
        </span>
        <strong>Add your first bill</strong>
        Rent, Wi-Fi or electricity
      </button>
    )

  const { b, item, live, paused } = front
  const pay = (card) =>
    open('payment', { b: card.b, item: card.item || { b: card.b }, onPaid: () => fly(card, true) })
  const resume = (card) => open('resume', { b: card.live })
  const skip = async () => await save(amend(db, item, { skip: true }), b.name + ' skipped once.', occurrenceCommand(item, { skip: true })) && fly(front)
  const pause = async () => await save(retire(db, live, today, 'paused'), b.name + ' paused.', billCommand(live, 'pause')) && fly(front)

  return (
    <div className="bill-stage">
      <div className="bill-sides">
        <SideButton
          icon="edit"
          name="Edit"
          disabled={busy || !live}
          onClick={() => open('editBill', { b: live, item: item?.b.id === live.id ? item : undefined })}
        />
        <SideButton icon="skip" name="Skip once" disabled={busy || !item} onClick={skip} />
        {paused ? (
          <SideButton icon="play" name="Resume" strong disabled={busy} onClick={() => resume(front)} />
        ) : (
          <SideButton icon="pause" name="Pause" disabled={busy || !live} onClick={pause} />
        )}
        <SideButton icon="clock" name="History" disabled={busy} onClick={() => open('bill', { b, item })} />
      </div>
      <div
        className="bill-stack"
        onPointerDown={(event) => {
          start.current = [event.clientX, event.clientY]
          swiped.current = false
        }}
        onPointerUp={(event) => {
          if (!start.current || busy || list.length < 2) return
          const x = event.clientX - start.current[0]
          const y = event.clientY - start.current[1]
          start.current = null
          if (Math.abs(x) < 44 || Math.abs(x) < Math.abs(y)) return
          swiped.current = true
          bring((x < 0 ? list[1] : list.at(-1)).group)
        }}
        // A mouse also sends a click after a swipe, which would press the card it ends on.
        onClickCapture={(event) => {
          if (swiped.current) event.stopPropagation()
          swiped.current = false
        }}
      >
        {/* A steady order in the page keeps every card mounted, so its move can be animated. */}
        {[...list]
          .sort((one, two) => one.group.localeCompare(two.group))
          .map((card) => (
            <BillCard
              key={card.group}
              card={card}
              index={list.indexOf(card)}
              phase={phase}
              onPay={pay}
              onResume={resume}
              onFront={() => bring(card.group)}
            />
          ))}
      </div>
    </div>
  )
}

export function StackDots({ cards, stack }) {
  const front = stack.list[0]
  if (cards.length < 2) return null
  const at = cards.findIndex((card) => card.group === front.group)
  const go = (by) => stack.bring(cards[(at + by + cards.length) % cards.length].group)
  return (
    <div className="stack-dots">
      <IconButton icon="left" label="Previous bill" onClick={() => go(-1)} />
      {cards.map((card, i) => (
        <i key={card.group} data-on={i === at || undefined} />
      ))}
      <IconButton icon="right" label="Next bill" onClick={() => go(1)} />
    </div>
  )
}
