import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Stepper } from '../../components/controls.jsx'
import { datePart, label, pad } from '../../domain/model.js'

export function MonthPicker() {
  const { month, today, goMonth, close } = useApp()
  const [year, setYear] = useState(Number(month.slice(0, 4)))
  const latest = datePart(today)
  const choose = (value) => {
    goMonth(value)
    close()
  }
  return (
    <div className="form">
      <Stepper
        lessLabel="Earlier year"
        moreLabel="Later year"
        atStart={year <= 2000}
        atEnd={year >= Number(latest.slice(0, 4))}
        less={() => setYear(year - 1)}
        more={() => setYear(year + 1)}
      >
        {year}
      </Stepper>
      <div className="months">
        {Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`).map((value) => (
          <button
            type="button"
            className="chip"
            key={value}
            disabled={value > latest}
            aria-pressed={value === month}
            aria-label={label(value, { month: 'long', year: 'numeric' })}
            onClick={() => choose(value)}
          >
            {label(value, { month: 'short' }).slice(0, 3)}
          </button>
        ))}
      </div>
      {month !== latest && (
        <button type="button" className="btn primary large" onClick={() => choose(latest)}>
          Back to this month
        </button>
      )}
    </div>
  )
}
