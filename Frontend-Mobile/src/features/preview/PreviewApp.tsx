import { usePathname } from 'expo-router'
import { useRef, useState, type ReactNode } from 'react'
import { useColorScheme, View } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatAmount } from '@/domain/model.js'
import { isLedger } from '@/domain/storage.js'
import { goAsk, goTo } from '@/lib/navigate'
import { Shell } from '@/shell/Shell'
import { useApp, type AppState, type Assist, type SaveLedger } from '@/state/app'
import { useSheetStack, type AnySheet, type SheetKind } from '@/state/sheets'
import { useSampleAccounts } from '@/state/useSampleAccounts'
import { useLedgerView } from '@/state/useLedgerView'
import { useToast } from '@/state/useToast'
import { turnTheme } from '@/theme/turn'
import type { Preferences } from '@/types'
import { dates } from './answers.js'
import { Bar, barHeight, Masked } from './Bar'
import { DescribeButton } from './parts'
import { fixture, scenarios, today } from './sample.js'
import { PreviewPanel } from './sheets'
import { ActivityTools, BillTools, Observation, PlanTools, ReportTools, Suggestion } from './tools'
import type { PreviewLedger, PreviewSheet } from './types'
import { useChats } from './useChats'
import { PreviewContext, type Options, type PreviewState } from './usePreview'

const everything: Options = { assistance: true, categoryHints: true, insights: true, recurring: true }

/** The same app around a sample ledger, with the assistant in it. Everything stays in memory. */
export function PreviewApp({ children }: { children: ReactNode }) {
  const saved = useApp()
  const phone = useColorScheme() === 'dark' ? 'dark' : 'light'
  const insets = useSafeAreaInsets()
  const chatting = usePathname().endsWith('/ask')
  const stack = useSheetStack()
  const accounts = useSampleAccounts(false)
  const [scenario, setScenario] = useState(scenarios[0])
  const [round, setRound] = useState(0)
  const [db, setDb] = useState<PreviewLedger>(() => fixture(scenario))
  const [prefs, setPrefs] = useState<Preferences>(() => ({ ...saved.prefs, theme: saved.scheme, exploring: true }))
  const [options, setOptions] = useState(everything)
  const [rules, setRules] = useState<Record<string, string>>({})
  const [dismissed, dismiss] = useState<string[]>([])
  const [error, setError] = useState('')
  const [toast, setToast] = useToast(stack.sheets.length > 0)
  const { view, setReportFrom, startOver } = useLedgerView(db, today)
  // A second quick tap still holds the ledger that the first one already replaced.
  const replaced = useRef<PreviewLedger | null>(null)

  const active = options.assistance && !prefs.hidden
  const chats = useChats(db, active && chatting)
  const scheme = prefs.theme || phone

  const save: SaveLedger = (next, message, command) => {
    if (replaced.current === db || prefs.hidden) return false
    if (!isLedger(next)) {
      setError('Check the sample entries and try again.')
      return false
    }
    replaced.current = db
    setDb(next)
    setError('')
    setToast(message ? { message, previous: command ? db : null } : null)
    return true
  }
  function open(kind: SheetKind, details: object = {}) {
    if (prefs.hidden) return
    setError('')
    const describe = kind === 'addBill' && active && <DescribeButton view="bills">Describe bills</DescribeButton>
    stack.push({ kind, ...(describe && { describe }), ...details } as AnySheet)
  }
  const panel = (sheet: PreviewSheet) => open('preview', sheet)
  const ask: PreviewState['ask'] = (question = '', context = null) => {
    if (!active) return
    if (question || context) chats.create(context, question)
    stack.clear()
    setToast(null)
    if (!chatting) goAsk()
  }
  function changePrefs(change: Partial<Preferences>) {
    if ('hidden' in change) {
      chats.stop()
      setToast(null)
      stack.clear()
    }
    setPrefs((current) => ({ ...current, ...change }))
  }
  function changeOptions(change: Partial<Options>) {
    if (change.assistance === false) {
      chats.stop()
      stack.clear()
      if (chatting) goTo('Home', '/preview')
    }
    setOptions((current) => ({ ...current, ...change }))
  }
  function reset(next: string) {
    replaced.current = null
    setScenario(next)
    setDb(fixture(next))
    setOptions(everything)
    setRules({})
    dismiss([])
    setError('')
    setToast(null)
    setRound(round + 1)
    startOver()
    chats.clear()
    stack.clear()
    goTo('Home', '/preview')
  }
  function exit() {
    chats.stop()
    goTo('Home')
  }

  const assist: Assist = {
    sheet: (sheet) => <PreviewPanel {...sheet} />,
    home: active && <Observation />,
    plan: active && <PlanTools />,
    bills: active && <BillTools />,
    describe: active && <DescribeButton view="entries">Describe entries</DescribeButton>,
    activity: (rows, from, to) => active && <ActivityTools {...{ rows, from, to }} />,
    reports: (report) => active && <ReportTools {...report} />,
    suggest: (props) => active && options.categoryHints && <Suggestion {...props} />,
  }
  const app: AppState = {
    ...view,
    assist,
    workspace: 'sample' + round,
    real: today,
    time: '21:30',
    demo: true,
    own: null,
    onPhone: null,
    started: true,
    unsent: 0,
    prefs,
    scheme,
    error,
    warning: error,
    notice: '',
    accounts,
    fmt: (paise, credit) => formatAmount(paise, prefs.hidden, credit),
    ask: active ? ask : null,
    add: (details) => open('entry', { date: today, ...details }),
    open: open as AppState['open'],
    close: (count) => stack.pop(count),
    reveal(next) {
      changePrefs({ hidden: false })
      stack.push(next)
    },
    save,
    changePrefs,
    setTheme: (theme, from) =>
      turnTheme({ now: scheme, to: theme || phone, from, change: () => changePrefs({ theme }) }),
    navigate(to, source = null) {
      if (to === 'Reports') setReportFrom(source ? { section: source } : null)
      stack.popAll()
      setToast(null)
      goTo(to, '/preview')
    },
    restore: async (next) => void save(next, 'Everything is restored.', 'sample'),
    setToast,
    snooze() {
      stack.pop()
      setToast({ message: 'Review dismissed for this preview.' })
    },
    // The preview has no workspaces of its own, so these all lead back to the app.
    begin: exit,
    signOut: exit,
    start: exit,
    switchProfile: exit,
    resetDemo: () => reset(scenario),
  }
  const preview: PreviewState = {
    active,
    chats,
    options,
    changeOptions,
    rules,
    setRules,
    dismissed,
    dismiss,
    scenario,
    reset,
    panel,
    ask,
    askAbout: (title, rows, from, to) =>
      ask('', { title: `${title} · ${dates(from, to)}`, ids: rows.map((row) => row.id), from, to }),
    exit,
    top: insets.top + barHeight,
  }
  return (
    <PreviewContext value={preview}>
      <Shell app={app} stack={stack} toast={toast} cover={prefs.hidden && <Masked />}>
        <Bar />
        {/* The band already keeps clear of the clock, so the screens below it start at the top. */}
        <SafeAreaInsetsContext value={{ ...insets, top: 0 }}>
          <View style={{ flex: 1 }}>{children}</View>
        </SafeAreaInsetsContext>
      </Shell>
    </PreviewContext>
  )
}
