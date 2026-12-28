import { useEffect, useRef, useId } from 'react'
import { useApp } from '../app/context.js'
import { IconButton } from './controls.jsx'
import { Icon } from './icons.jsx'

export function Dialog({ title, eyebrow, children, wide, back }) {
  const ref = useRef(null)
  const heading = useId()
  const { close } = useApp()
  function dismiss() {
    const dialog = ref.current
    if (dialog.dataset.closing) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !dialog.animate) {
      close()
      return
    }
    dialog.dataset.closing = 'true'
    const transform = matchMedia('(max-width:720px)').matches ? 'translateY(34px)' : 'translateX(28px)'
    const exit = dialog.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform },
      ],
      { duration: 185, easing: 'ease-in', fill: 'forwards' }
    )
    exit.onfinish = () => {
      if (dialog.open && dialog.isConnected) close()
    }
  }
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement
    const billTrigger = previous?.closest('.bill-row,.rule-row')
    const list = billTrigger?.closest('.schedule-list,.bill-strip')
    dialog.showModal()
    dialog.querySelector('[data-focus]')?.focus()
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
      else if (billTrigger) {
        const target =
          (list?.isConnected && list.querySelector('.bill-row')) ||
          document.querySelector('.bill-row,.bill-heading .btn,.bills-view .primary')
        target?.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <dialog
      className={'sheet' + (wide ? ' wide-sheet' : '')}
      aria-labelledby={heading}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          dismiss()
      }}
    >
      <header className="sheet-head">
        <div>
          {back && (
            <button className="text-button sheet-back" type="button" onClick={dismiss}>
              <Icon name="left" size={15} />
              Back
            </button>
          )}
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2 id={heading}>{title}</h2>
        </div>
        <IconButton label="Close dialog" icon="close" onClick={dismiss} />
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}
