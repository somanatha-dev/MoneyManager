import { addOne, goTo, isFull, useSeveral } from '../../app/several.js'
import { BrandMark, Icon } from '../../components/icons.jsx'
import { addTitle, lineOf, pickTitle } from '../../domain/several.js'
import { Circle } from './Circle.jsx'

/** The first thing to see when this browser has several accounts. It never shows an amount or an address. */
export function Picker() {
  const list = useSeveral()
  return (
    <main className="picker">
      <BrandMark />
      <h1 className="title">{pickTitle}</h1>
      <ul>
        {list.map((item, place) => (
          <li key={item.id} style={{ '--place': place }}>
            <button type="button" onClick={(event) => goTo(item.id, event.currentTarget.firstElementChild)}>
              <Circle item={item} dial />
              <strong>{item.name}</strong>
              <small>{lineOf(item)}</small>
            </button>
          </li>
        ))}
        {!isFull() && (
          <li style={{ '--place': list.length }}>
            <button type="button" onClick={addOne}>
              <span className="circle plus">
                <Icon name="plus" size={38} />
              </span>
              <strong>{addTitle}</strong>
              <small />
            </button>
          </li>
        )}
      </ul>
    </main>
  )
}
