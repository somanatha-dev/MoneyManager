import { useApp } from '../app/context.js'
import { Empty } from './controls.jsx'
import { Icon } from './icons.jsx'
import { expenses, inbound, label, levels, names, sum, twelve } from '../domain/model.js'

const categoryGlyph = { veg: 'carrot', fruit: 'apple', food: 'dining', car: 'car', house: 'home' }

const typeGlyph = { salary: 'bank', income: 'in', borrow: 'wallet', repay: 'out', invest: 'chart' }

export function CategoryIcon({ cat, type = 'expense' }) {
  return (
    <span className={'category-icon tone-' + (cat || type)}>
      <Icon name={categoryGlyph[cat] || typeGlyph[type] || 'tag'} />
    </span>
  )
}

export function Entries({ rows, empty = 'No entries here yet.', dated = false, showCategory = false }) {
  const { db, fmt, open } = useApp()
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <div className="entries">
      {rows.map((row) => {
        const category = db.cats.find((cat) => cat.id === row.cat)
        const credit = inbound(row)
        const title = row.note || category?.name || names[row.type]
        return (
          <button
            type="button"
            className="entry"
            key={row.id}
            onClick={() => open('entry', { id: row.id })}
          >
            <CategoryIcon cat={row.cat} type={row.type} />
            <span className="entry-text">
              <strong>{title}</strong>
              <small>
                {row.bill && 'Bill · '}
                {dated ? label(row.date) : twelve(row.time)}
                <span className="text-dot" />
                {row.type === 'expense' ? levels[row.level] : names[row.type]}
                {showCategory && category && title !== category.name && (
                  <>
                    <span className="text-dot" />
                    {category.name}
                  </>
                )}
              </small>
            </span>
            <strong className={credit ? 'money positive' : 'money'}>
              {fmt(row.amount * (credit ? 1 : -1), credit)}
            </strong>
          </button>
        )
      })}
    </div>
  )
}

export function Groups({ rows }) {
  const { fmt } = useApp()
  if (!rows.length) return <Empty icon="search">No matching entries.</Empty>
  return (
    <div className="groups">
      {[...new Set(rows.map((row) => row.date))].map((date) => {
        const entries = rows.filter((row) => row.date === date)
        return (
          <section key={date}>
            <div className="group-head">
              <h3>
                {label(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              </h3>
              <span>{fmt(sum(expenses(entries)))} spent</span>
            </div>
            <Entries rows={entries} showCategory />
          </section>
        )
      })}
    </div>
  )
}
