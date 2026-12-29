import { Links, TextButton } from '@/components/buttons'
import { asScope } from '@/domain/filters.js'
import { nameSpan } from '@/domain/language.js'
import { datePart, lastDay } from '@/domain/model.js'
import { toRemember } from '@/domain/suggest.js'
import type { AppState, Assist } from '@/state/app'
import type { LedgerData } from '@/types'
import { AssistantSheet } from './AssistantSheet'
import { IconHelp, Insights, Noticed } from './ai'
import { DayHints, SearchHelp } from './hints'
import { Remember } from './Remember'
import { BillTools, DescribeButton, Guess, Observation, PlanTools } from './tools'
import type { AssistantInfo } from './types'
import { aiState } from './words.js'

type Props = {
  connected: boolean
  info: AssistantInfo | null
  active: boolean
  db: LedgerData
  open: AppState['open']
  ask: NonNullable<AppState['ask']>
}

/** The assistant of a signed-in account. Without an account there is none, because the server works out the answers. */
export function useAssist({ connected, info, active, db, open, ask }: Props): Assist | null {
  if (!connected) return null
  const settings = info?.settings
  const suggests = active && !!settings?.suggest
  return {
    sheet: (sheet) => (sheet.kind === 'assist' ? <AssistantSheet {...sheet} /> : null),
    home: (usual) => (active ? <Observation>{usual}</Observation> : usual),
    noticed: active && settings?.observe && aiState(info) === 'on' && <Noticed />,
    plan: <PlanTools />,
    bills: active && <BillTools />,
    describe: active && (
      <DescribeButton small view="entries">
        Describe entries
      </DescribeButton>
    ),
    describeBills: active && <DescribeButton view="bills">Describe bills</DescribeButton>,
    guess: (props) => suggests && <Guess {...props} />,
    icon: (props) => suggests && <IconHelp {...props} />,
    insights: (period) => active && <Insights {...period} />,
    /** After a category was chosen by hand: whether the same words should lead to it again. */
    suggest({ note, cat }) {
      const pattern = suggests && toRemember(db, note, cat)
      return pattern ? <Remember pattern={pattern} cat={cat} /> : null
    },
    search: (props) => active && <SearchHelp {...props} />,
    day: (day) => active && settings?.observe && <DayHints day={day} />,
    activity: ({ rows, from, to, filters }) =>
      active &&
      rows.length > 0 && (
        <TextButton
          icon="spark"
          onPress={() => ask('', { ...asScope(filters, rows, { from, to }), topic: 'selection', label: 'Activity' })}
        >
          Ask about these entries
        </TextButton>
      ),
    reports: ({ period: { from, to }, scope }) =>
      active && (
        <Links>
          <TextButton
            onPress={() =>
              ask('Explain this selection', {
                ...{ topic: 'selection', label: 'Reports', types: ['expense'], from, to },
                ...scope,
              })
            }
          >
            Explain this spending
          </TextButton>
          {from.endsWith('-01') && datePart(from) === datePart(to) && (
            <TextButton onPress={() => ask('Monthly review of ' + nameSpan(from, lastDay(datePart(to)), to))}>
              Monthly review
            </TextButton>
          )}
        </Links>
      ),
    settings: () => open('assist', { view: 'settings' }),
  }
}
