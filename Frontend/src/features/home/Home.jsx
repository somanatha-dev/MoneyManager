import { chartModes, useApp } from '../../app/context.js'
import { Segments } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { earlier, expenses, lastDay } from '../../domain/model.js'
import { DayPanel } from '../activity/DayPanel.jsx'
import { BillStrip, ReminderLine } from '../bills/BillStrip.jsx'
import { HomeInsights } from './HomeInsights.jsx'
import { MonthlyStatement } from './MonthlyStatement.jsx'
import { SpendingPace } from './SpendingPace.jsx'
import { Priority } from '../reports/breakdowns.jsx'
import { Statement } from '../reports/cashflow.jsx'

export function Home() {
  const { assist, month, today, data, prefs, mode, setMode, showReport, fmt, db, open, demo, rate } =
    useApp()
  const from = month + '-01'
  const to = earlier(today, lastDay(month))

  const empty = !demo && !db.rows.some((r) => r.type === 'expense')
  const tabs = ['Spending pace', 'Money flow', 'Priorities']
  return (
    <>
      {empty && data.budget != null && (
        <div className="welcome">
          <button className="btn primary" onClick={() => open('entry', { date: today })}>
            <Icon name="plus" />
            Add first expense
          </button>
          {!rate.salary && (
            <button className="text-button" onClick={() => open('salary')}>
              Set salary
            </button>
          )}
        </div>
      )}
      <div className={'overview' + (prefs.dayFirst ? ' day-first' : '')}>
        <MonthlyStatement />
        <div className="panel daily">
          <BillStrip />
          {prefs.showDay && <DayPanel compact />}
        </div>
        <section className="panel chart-card">
          <div className="chart-toolbar">
            <Segments
              label="Home chart"
              values={tabs}
              value={tabs[chartModes.indexOf(mode)]}
              select={(v) => setMode(chartModes[tabs.indexOf(v)])}
            />
            <select aria-label="Home chart" value={mode} onChange={(e) => setMode(e.target.value)}>
              {chartModes.map((m, i) => (
                <option key={m} value={m}>
                  {tabs[i]}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="text-button open-report"
              aria-label="Open report"
              onClick={() => showReport(mode)}
            >
              <span>Open report</span>
              <Icon name="out" size={17} />
            </button>
          </div>
          <div className="chart-content enter" key={mode + month}>
            {mode === 'Pace' ? (
              <SpendingPace />
            ) : mode === 'Money flow' ? (
              <>
                <div className="chart-heading">
                  <div>
                    <h2>Money flow</h2>
                    <p>From opening to closing cash</p>
                  </div>
                </div>
                <Statement data={data} from={from} to={to} />
              </>
            ) : (
              <>
                <div className="chart-heading">
                  <div>
                    <h2>Spending by priority</h2>
                    <p>{fmt(data.expense)} in expenses</p>
                  </div>
                </div>
                <Priority rows={expenses(data.rows)} from={from} to={to} />
              </>
            )}
          </div>
          {assist?.home}
        </section>
        <div className="attention">
          <ReminderLine />
          {prefs.showInsights && <HomeInsights />}
        </div>
      </div>
    </>
  )
}
