import { Icon } from '../../components/icons.jsx'
import { isSuper } from '../../domain/people.js'
import { colourOf, letterOf } from '../../domain/several.js'

/** One account: its letter in its colour. The super admin has a small shield. `dial` is for the large ones. */
export function Circle({ item, dial }) {
  return (
    <span className={dial ? 'circle dialled' : 'circle'} style={{ '--colour': colourOf(item) }} aria-hidden="true">
      <span>{letterOf(item)}</span>
      {isSuper(item) && (
        <i>
          <Icon name="shield" size={dial ? 22 : 13} weight={2.3} />
        </i>
      )}
    </span>
  )
}
