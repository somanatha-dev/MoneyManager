// What broke in somebody's app. Only the super admin sees any of this.
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { Between, Card, CardHead, Empty, RowItem, Tag, Tile } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import {
  isTight,
  newReports,
  reportFacts,
  reportLine,
  reportText,
  reportTime,
  reportWho,
  spaceText,
  type Report,
  type Space,
  type WholeReport,
} from '@/domain/reports.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { CopyButton } from './CopyButton'
import { Sure } from './Sure'

/** The last list at once, and a fresh one as soon as it is here. */
function useReports() {
  const { reports } = useApp().accounts
  useEffect(() => void reports.load(), [reports])
  return useSyncExternalStore(reports.subscribe, reports.get)
}

const looks = { new: ['warn', 'New, '], seen: ['plain', ''], solved: ['good', 'Solved, '] } as const
function ReportRow({ report, first }: { report: Report; first?: boolean }) {
  const { open, today } = useApp()
  const { id, state, last } = report
  const [tone, word] = looks[state]
  return (
    <RowItem
      first={first}
      arrow
      lead={<Tile icon={state === 'solved' ? 'check' : 'alert'} tone={tone} />}
      title={reportWho(report)}
      text={`${reportLine(report)}\n${word}${reportTime(last, today)}`}
      onPress={() => open('report', { id })}
    />
  )
}

function SpaceBar({ space }: { space: Space }) {
  const c = useColors()
  const tight = isTight(space)
  const part = Math.min(100, Math.max(1, Math.round((space.used / space.most) * 100)))
  return (
    <View style={[styles.space, { backgroundColor: tight ? c.warnSoft : c.raised }]}>
      <Between>
        <Text kind="label">Database</Text>
        <Text kind="sub">{spaceText(space)}</Text>
      </Between>
      <View
        accessible
        accessibilityLabel={part + ' percent full'}
        style={[styles.bar, { backgroundColor: tight ? c.card : c.raisedMore }]}
      >
        <View style={[styles.bar, { width: `${part}%`, backgroundColor: tight ? c.warn : c.accent }]} />
      </View>
      {tight && <Text kind="sub">When it is full, nobody can save any more. DEPLOY.md says what to do.</Text>}
    </View>
  )
}

const listed = 3
const calm = 'Nothing has gone wrong so far.'

export function ReportsCard() {
  const { open } = useApp()
  const { list, space, problem } = useReports()
  const fresh = newReports(list)
  return (
    <Card>
      <CardHead title="Error reports">
        {fresh > 0 && <Tag tone="warn">{fresh + ' new'}</Tag>}
        <TextButton onPress={() => open('reports')}>
          {list && list.length > listed ? 'See all ' + list.length : 'Open'}
        </TextButton>
      </CardHead>
      {list?.slice(0, listed).map((report, i) => (
        <ReportRow key={report.id} report={report} first={!i} />
      ))}
      {!list?.length && (
        <Text kind="sub" style={styles.calm}>
          {list ? calm : problem || 'Looking it up'}
        </Text>
      )}
      {space && isTight(space) && <SpaceBar space={space} />}
    </Card>
  )
}

export function ErrorReports() {
  const { list, space, problem } = useReports()
  return (
    <Sheet title="Error reports">
      <Form>
        <Text kind="sub">
          What broke in an app, and for whom. It never says anything about money. Kept for 90 days.
        </Text>
        <Message>{problem}</Message>
        {!!list?.length && (
          <View>
            {list.map((report, i) => (
              <ReportRow key={report.id} report={report} first={!i} />
            ))}
          </View>
        )}
        {list && !list.length && <Empty icon="check">{calm}</Empty>}
        {!list && !problem && <Text color="muted">Looking it up</Text>}
        {space && <SpaceBar space={space} />}
      </Form>
    </Sheet>
  )
}

function Fact({ name, value, first }: { name: string; value: string; first: boolean }) {
  const { line } = useColors()
  return (
    <View style={[styles.fact, !first && { borderTopWidth: 1, borderColor: line }]}>
      <Text color="muted" style={styles.factName}>
        {name}
      </Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  )
}

export function ErrorReport({ id }: { id: string }) {
  const { accounts, today, close, setToast } = useApp()
  const { reports } = accounts
  const { raised } = useColors()
  const [report, setReport] = useState<WholeReport | null>(null)
  const [asked, ask] = useState(false)
  const [steps, showSteps] = useState(false)
  const { busy, message, setMessage, run } = useTask()
  // Once, when the sheet opens.
  const load = useEffectEvent(() => reports.read(reports.get().list?.find((item) => item.id === id) ?? { id }))
  useEffect(() => {
    let here = true
    load().then(
      (found) => here && setReport(found),
      (error: Error) => here && setMessage(error.message)
    )
    return () => void (here = false)
  }, [setMessage])
  const finish = (task: (report: Report) => Promise<unknown>, words: string) =>
    run(async () => {
      await task(report!)
      setToast({ message: words })
      close()
    })
  return (
    <Sheet title="What broke">
      <Form>
        <Message>{message}</Message>
        {!report && !message && <Text color="muted">Looking it up</Text>}
        {report && (
          <>
            {!!report.note && (
              <View style={[styles.space, { backgroundColor: raised }]}>
                <Text>{report.note}</Text>
                <Text kind="sub">{reportWho(report)}</Text>
              </View>
            )}
            <View>
              {reportFacts(report, today).map(([name, value], i) => (
                <Fact key={name} name={name} value={value} first={!i} />
              ))}
            </View>
            {report.place.length > 0 && (
              <TextButton style={styles.more} onPress={() => showSteps(!steps)}>
                {steps ? 'Hide the way to the mistake' : 'Show the way to the mistake'}
              </TextButton>
            )}
            {steps && (
              <View style={[styles.space, { backgroundColor: raised }]}>
                {report.place.map((step, i) => (
                  <Text key={i} kind="small">
                    {step}
                  </Text>
                ))}
              </View>
            )}
            <CopyButton text={reportText(report, today)}>Copy for whoever repairs it</CopyButton>
            {asked ? (
              <Sure
                text="Delete this report? It cannot be brought back."
                words={['Yes, delete', 'Deleting']}
                busy={busy}
                no={() => ask(false)}
                yes={() => finish(reports.remove, 'The report is deleted.')}
              />
            ) : (
              <Buttons>
                <Button grow tone="danger" onPress={() => ask(true)}>
                  Delete
                </Button>
                {report.state !== 'solved' && (
                  <Button
                    grow
                    tone="primary"
                    disabled={busy}
                    onPress={() => finish(reports.solve, 'Solved. If it comes back, you hear about it again.')}
                  >
                    Solved
                  </Button>
                )}
              </Buttons>
            )}
          </>
        )}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  calm: { marginTop: 4 },
  space: { gap: 8, marginTop: 4, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fact: { flexDirection: 'row', gap: 16, paddingVertical: 9 },
  factName: { width: 92 },
  factValue: { flex: 1, minWidth: 0 },
  more: { alignSelf: 'flex-start' },
})
