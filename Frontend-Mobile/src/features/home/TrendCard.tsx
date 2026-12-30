import { View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Card, CardHead, Empty, Insight } from '@/components/cards'
import { PaceChart } from '@/components/charts/PaceChart'
import { everydaySeries } from '@/domain/chartData.js'
import { topLeak } from '@/domain/insights.js'
import { days, earlier, evenPace, firstDay, label, lastDay } from '@/domain/model.js'
import { useApp, type AppState } from '@/state/app'
import { FlowSummary, NeedsSplit } from '@/features/reports/sections'

function paceStory({ db, data, month, today, fmt, prefs }: AppState): [title: string, text: string] {
  const day = Number(earlier(today, lastDay(month)).slice(-2))
  const limit = data.dailyLimit
  if (limit == null) return ['Your spending so far', 'Set a limit to compare it with an even pace.']
  const gap = evenPace(db, month, day, limit) - data.everyday
  const rupees = Math.round(Math.abs(gap) / 100) * 100
  const side = gap < 0 ? 'over pace' : 'under pace'
  return [
    prefs.hidden ? (gap < 0 ? 'Over pace' : 'Under pace') : `${fmt(rupees)} ${side}`,
    `${fmt(data.everyday)} of your ${fmt(limit)} for everyday spending.`,
  ]
}

function Pace() {
  const { db, data, month, today, prefs } = useApp()
  const end = earlier(today, lastDay(month))
  if (prefs.hidden) return <Empty icon="eyeOff">The chart is hidden with your amounts.</Empty>
  return (
    <PaceChart
      series={everydaySeries(data.rows, Number(end.slice(-2)))}
      limit={data.dailyLimit}
      count={days(month)}
      first={firstDay(db, month)}
      name={'Everyday spending up to ' + label(end, { day: 'numeric', month: 'long' })}
    />
  )
}

function Leak() {
  const { db, data, fmt, open, prefs } = useApp()
  const leak = topLeak(db, data.rows)
  if (!prefs.showInsights || !leak) return null
  return (
    <Insight end={<TextButton onPress={() => open('breakdown', { cat: leak.cat.id, level: 2 })}>See why</TextButton>}>
      {`${leak.cat.name} is ${fmt(leak.amount)} of your ${fmt(leak.total)} unnecessary spending.`}
    </Insight>
  )
}

export function TrendCard() {
  const app = useApp()
  const { prefs, data, fmt, navigate, assist } = app
  const [paceTitle, paceText] = paceStory(app)
  const [title, text] =
    prefs.chart === 'Priority'
      ? ['How much you needed', 'Everything you spent this month.']
      : prefs.chart === 'Money flow'
        ? [fmt(data.cash) + ' is still yours', 'After everything that came in and went out.']
        : [paceTitle, paceText]
  return (
    <Card>
      <CardHead title={title} text={text}>
        <TextButton onPress={() => navigate('Reports', prefs.chart)}>Report</TextButton>
      </CardHead>
      <View style={{ marginTop: 14 }}>
        {prefs.chart === 'Priority' ? (
          <NeedsSplit data={data} />
        ) : prefs.chart === 'Money flow' ? (
          <FlowSummary data={data} />
        ) : (
          <Pace />
        )}
      </View>
      {assist ? assist.home(<Leak />) : <Leak />}
    </Card>
  )
}
