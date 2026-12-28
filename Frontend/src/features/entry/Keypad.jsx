import { Icon } from '../../components/icons.jsx'
import { pressKey } from './pressKey.js'

const keys = ['1', '2', '3', 'back', '4', '5', '6', 'next', '7', '8', '9', 'save', '.', '0', '00']

export function Keypad({ value, change, ready, saveLabel, next }) {
  return (
    <div className="keypad" data-next={next ? '' : undefined}>
      {keys.map((key) => {
        if (key === 'save')
          return (
            <button key={key} className="key save" data-ready={ready}>
              {saveLabel}
            </button>
          )
        if (key === 'next')
          return next ? (
            <button key={key} type="button" className="key next" onClick={next}>
              Save and next
            </button>
          ) : null
        return (
          <button
            key={key}
            type="button"
            className="key"
            aria-label={key === 'back' ? 'Delete' : undefined}
            onClick={() => change(pressKey(value, key))}
          >
            {key === 'back' ? <Icon name="back" size={25} /> : key}
          </button>
        )
      })}
    </div>
  )
}
