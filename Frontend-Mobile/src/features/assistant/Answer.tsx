import { StyleSheet, View } from 'react-native'
import { Button, Chip, Chips, TextButton } from '@/components/buttons'
import { Note, Pair, RowItem } from '@/components/cards'
import { Text } from '@/components/Text'
import { lowerFirst } from '@/components/words'
import { fullDate } from '@/domain/bills.js'
import type { EvidenceFilter } from '@/domain/evidence.js'
import { useApp, type View as ViewName } from '@/state/app'
import type { SheetKind } from '@/state/sheets'
import { fonts } from '@/theme/type'
import { AIOffer, AITag, Waiting } from './ai'
import { useConnected } from './connected'
import { Bars, Say } from './parts'
import type { AnswerData, AssistantView, ChatView, Proposal } from './types'
import { noticeOf, proposalNames, proposalStates } from './words.js'

function DueBill({ bill, first }: { bill: NonNullable<AnswerData['bills']>[number]; first: boolean }) {
  const { items, open, fmt, navigate } = useApp()
  const live = items.find((item) => item.key === bill.key)
  return (
    <RowItem
      first={first}
      title={bill.name}
      text={fullDate(bill.due) + (live ? '' : ', paid or changed since')}
      amount={bill.amount == null ? 'No amount yet' : (bill.estimate ? 'about ' : '') + fmt(bill.amount)}
      arrow
      onPress={() => (live ? open('bill', { item: live, b: live.b }) : navigate('Bills'))}
    />
  )
}

/** Sentences chosen by AI. Their amounts were filled in by the server, from the same entries. */
function Explanation({ points, explain, notice, by }: AnswerData) {
  if (explain === 'wait') return <Waiting>Adding an explanation…</Waiting>
  const why = noticeOf(notice)
  if (!points?.length)
    return notice === 'rules' ? <AIOffer>{why}</AIOffer> : why ? <Text kind="small">{why}</Text> : null
  return (
    <View style={styles.points}>
      {!by && <AITag>Explained with AI</AITag>}
      {points.map(({ text, possible }, i) => (
        <Say key={i} selectable parts={possible ? ['Possible reason: ', ...text] : text} />
      ))}
    </View>
  )
}

function Prepared({ proposal }: { proposal: Proposal }) {
  const { panel } = useConnected()
  const { kind, state = 'open' } = proposal
  if (state === 'open')
    return (
      <Button tone="primary" onPress={() => panel({ view: 'proposal', proposal })} style={styles.action}>
        {proposalNames[kind][0]}
      </Button>
    )
  return (
    <View style={styles.action}>
      {state === 'done' ? (
        <Note icon="check" color="good">
          {proposalStates.done}
        </Note>
      ) : (
        <Text kind="label">{proposalStates[state]}</Text>
      )}
    </View>
  )
}

/** One reply: a sentence, the figures behind it, and what can be done with them. */
export const Answer: ChatView['Answer'] = ({ message, submit, last }) => {
  const { open, navigate, fmt } = useApp()
  const { chats, panel, isOld } = useConnected()
  const answer = message.answer!
  const { text, metrics = [], groups, bars, rows, bills = [], source, action, proposal, options = [] } = answer
  const show = (title: string, filter: EvidenceFilter, more?: Partial<Extract<AssistantView, { view: 'rows' }>>) =>
    panel({ view: 'rows', title, filter, ...more })
  // Buttons for the open question stay away once the chat has moved on.
  const choices = last && !chats.busy ? options : []
  return (
    <View style={{ gap: 2 }}>
      {answer.by && <AITag>Answered with AI</AITag>}
      <Say selectable parts={text} style={styles.text} />
      <Explanation {...answer} />
      {metrics.map(({ name, value, shown, how, filter, note }) => (
        <Pair
          key={name}
          name={note ? `${name}, ${lowerFirst(note)}` : name}
          below={how && <Say kind="small" parts={how} />}
          value={shown ?? (value == null ? 'Not known' : fmt(value))}
          onPress={filter && (() => show(name, filter))}
        />
      ))}
      {!!groups?.list.length && (
        <Bars
          title={groups.title}
          list={groups.list.map(({ name, diff, now, then }) => ({
            name,
            amount: fmt(diff, true),
            size: Math.abs(diff),
            less: diff < 0,
            onPress: () => show(name, now, { then }),
          }))}
        />
      )}
      {!!bars?.list.length && (
        <Bars
          title={bars.title}
          list={bars.list.map(({ name, value, filter }) => ({
            name,
            amount: fmt(value),
            size: value,
            onPress: filter && (() => show(name, filter)),
          }))}
        />
      )}
      {bills.map((bill, i) => (
        <DueBill key={bill.key} bill={bill} first={!i} />
      ))}
      {!!rows?.count && (
        <TextButton
          icon="list"
          onPress={() => show('Behind this answer', rows.filter, { expected: rows })}
          style={styles.evidence}
        >
          {`${rows.count === 1 ? 'See the entry' : `See the ${rows.count} entries`}, ${fmt(rows.total)}`}
        </TextButton>
      )}
      {source && <Say kind="small" parts={source} style={styles.source} />}
      {proposal && <Prepared proposal={proposal} />}
      {choices.length > 0 && (
        <Chips style={styles.action}>
          {choices.map((option) => (
            <Chip key={option} onPress={() => submit(option)}>
              {option}
            </Chip>
          ))}
        </Chips>
      )}
      {action && (
        <Button
          style={styles.action}
          onPress={() => {
            const { page, open: kind, with: details } = action.to
            if (page) navigate(page as ViewName)
            else open(kind as SheetKind, details as never)
          }}
        >
          {action.label}
        </Button>
      )}
      {isOld(message) && (
        <View style={styles.source}>
          <Note icon="clock">Your entries changed after this answer.</Note>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  text: { marginBottom: 6, fontSize: 17, lineHeight: 25, fontFamily: fonts.regular },
  points: { gap: 8, marginBottom: 8, alignItems: 'flex-start' },
  evidence: { alignSelf: 'flex-start', marginTop: 4 },
  source: { marginTop: 8 },
  action: { alignSelf: 'flex-start', marginTop: 12 },
})
