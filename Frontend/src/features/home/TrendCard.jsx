import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { PaceChart } from '../../components/charts/PaceChart.jsx'
import { Icon } from '../../components/icons.jsx'
import { everydaySeries } from '../../domain/chartData.js'
import { topLeak } from '../../domain/insights.js'
import { days, earlier, evenPace, firstDay, label, lastDay } from '../../domain/model.js'
import { FlowSummary, NeedsSplit } from '../reports/sections.jsx'

function paceStory({ db, data, month, today, fmt, hidden }) {
  const day = Number(earlier(today, lastDay(month)).slice(-2))
  const limit = data.dailyLimit
  if (limit == null) return ['Your spending so far', 'Set a limit to compare it with an even pace.']
  const gap = evenPace(db, month, day, limit) - data.everyday
  const rupees = Math.round(Math.abs(gap) / 100) * 100
  const side = gap < 0 ? 'over pace' : 'under pace'
  return [
    hidden ? (gap < 0 ? 'Over pace' : 'Under pace') : `${fmt(rupees)} ${side}`,
    `${fmt(data.everyday)} of your ${fmt(limit)} for everyday spending.`,
  ]
}

function Pace() {
  const { db, data, month, today, prefs } = useApp()
  const last = Number(earlier(today, lastDay(month)).slice(-2))
  if (prefs.hidden) return <p className="empty">The chart is hidden with your amounts.</p>
  return (
    <PaceChart
      series={everydaySeries(data.rows, last)}
      limit={data.dailyLimit}
      count={days(month)}
      first={firstDay(db, month)}
      name={'Everyday spending up to ' + label(earlier(today, lastDay(month)), { day: 'numeric', month: 'long' })}
    />
  )
}

function Insight() {
  const { db, data, fmt, open, prefs } = useApp()
  const leak = topLeak(db, data.rows)
  if (!prefs.showInsights || !leak) return null
  return (
    <div className="insight">
      <Icon name="spark" />
      <span>
        {leak.cat.name} is {fmt(leak.amount)} of your {fmt(leak.total)} unnecessary spending.
      </span>
      <button type="button" className="text-button" onClick={() => open('breakdown', { cat: leak.cat.id, level: 2 })}>
        See why
      </button>
    </div>
  )
}

export function TrendCard() {
  const app = useApp()
  const { prefs, data, fmt, navigate, assist } = app
  const views = {
    Pace: [...paceStory({ ...app, hidden: prefs.hidden }), <Pace key="chart" />],
    Priority: ['How much you needed', 'Everything you spent this month.', <NeedsSplit key="chart" data={data} />],
    'Money flow': [
      fmt(data.cash) + ' is still yours',
      'After everything that came in and went out.',
      <FlowSummary key="chart" data={data} />,
    ],
  }
  const [title, text, chart] = views[prefs.chart] || views.Pace
  return (
    <section className="card home-trend">
      <CardHead title={title}>
        <button type="button" className="text-button" onClick={() => navigate('Reports', prefs.chart)}>
          Report
        </button>
      </CardHead>
      <p className="sub">{text}</p>
      <div className="trend-chart">{chart}</div>
      {assist.home(<Insight />)}
    </section>
  )
}
