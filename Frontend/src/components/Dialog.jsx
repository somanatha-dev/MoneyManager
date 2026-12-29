import { useContext, useEffect, useId, useRef } from 'react'
import { DismissContext, useApp } from '../app/context.js'
import { IconButton } from './controls.jsx'

const matches = (query) => matchMedia(query).matches

// Back when the sheet was opened from another one, close otherwise.
export function CloseButton({ back, className }) {
  const dismiss = useContext(DismissContext)
  return (
    <IconButton
      className={className}
      icon={back ? 'left' : 'close'}
      label={back ? 'Back' : 'Close'}
      onClick={dismiss}
    />
  )
}

// A native dialog: focus stays inside, Escape closes it, and focus returns to what opened it.
// `header` replaces the title row. It needs its own CloseButton.
export function Dialog({ title, children, wide, back, className = '', header }) {
  const ref = useRef(null)
  const heading = useId()
  const { close } = useApp()

  function dismiss() {
    const dialog = ref.current
    if (dialog.dataset.closing) return
    if (matches('(prefers-reduced-motion: reduce)') || !dialog.animate) return close()
    dialog.dataset.closing = 'true'
    const away = matches('(min-width: 700px)') ? 'translateY(16px) scale(.985)' : 'translateY(60%)'
    dialog.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: away, opacity: 0 },
      ],
      {
        duration: 190,
        easing: 'ease-in',
        fill: 'forwards',
      }
    ).onfinish = () => {
      if (dialog.open && dialog.isConnected) close()
    }
  }

  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement
    dialog.showModal()
    dialog.querySelector('[data-focus]')?.focus()
    return () => {
      dialog.close()
      const target = previous instanceof HTMLElement && previous.isConnected ? previous : null
      ;(target || document.getElementById('main'))?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      className={['sheet', wide && 'wide', className].filter(Boolean).join(' ')}
      aria-labelledby={heading}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        // Only a press on the backdrop lands on the dialog itself, outside its box.
        if (event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
        if (!inside) dismiss()
      }}
    >
      {header ? (
        <DismissContext value={dismiss}>
          <h2 id={heading} className="sr-only">
            {title}
          </h2>
          {header}
        </DismissContext>
      ) : (
        <header className="sheet-head">
          {back && <IconButton className="back" label="Back" icon="left" onClick={dismiss} />}
          <h2 id={heading}>{title}</h2>
          <IconButton label="Close" icon="close" onClick={dismiss} />
        </header>
      )}
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}
