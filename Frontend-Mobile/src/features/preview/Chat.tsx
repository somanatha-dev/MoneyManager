import * as Clipboard from 'expo-clipboard'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react'
import { AccessibilityInfo, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { Button, Chip, Chips, IconButton, Links, TextButton } from '@/components/buttons'
import { noOutline } from '@/components/fields'
import { Text } from '@/components/Text'
import { money } from '@/domain/model.js'
import { goBack } from '@/lib/navigate'
import { useKeyboard } from '@/lib/useKeyboard'
import { appear, rise } from '@/theme/motion'
import { createStyles, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { Answer } from './Answer'
import { examples } from './answers.js'
import { Examples } from './parts'
import type { ChatContext, Reply } from './types'
import type { Message } from './useChats'
import { usePreview } from './usePreview'

type Submit = (text?: string, retry?: Message) => void

const asText = ({ text, metrics = [], source }: Reply) =>
  [text, ...metrics.map(({ name, value }) => name + ' ' + money(value)), source].filter(Boolean).join('\n')

function ReplyTools({ message, submit }: { message: Message; submit: Submit }) {
  const { chats, db } = usePreview()
  const { muted, accentText } = useTheme().colors
  const [notice, setNotice] = useState('')
  const [rating, setRating] = useState('')
  const { answer } = message
  const rate = (value: string) => {
    setRating(value)
    setNotice('Noted, in this preview only')
  }
  async function copy(reply: Reply) {
    const copied = await Clipboard.setStringAsync(asText(reply)).catch(() => false)
    setNotice(copied ? 'Copied' : 'Could not copy. Hold the text to select it.')
  }
  return (
    <Links>
      {!chats.busy && !db.confirmed?.includes(message.id) && (
        <TextButton color={muted} onPress={() => submit(message.input, message)}>
          Retry
        </TextButton>
      )}
      {answer && !answer.error && (
        <>
          <TextButton color={muted} onPress={() => copy(answer)}>
            Copy
          </TextButton>
          {['Useful', 'Not useful'].map((value) => (
            <TextButton
              key={value}
              selected={rating === value}
              color={rating === value ? accentText : muted}
              onPress={() => rate(value)}
            >
              {value}
            </TextButton>
          ))}
        </>
      )}
      {!!notice && (
        <Text kind="small" accessibilityLiveRegion="polite" style={{ alignSelf: 'center' }}>
          {notice}
        </Text>
      )}
    </Links>
  )
}

function Turn({ message, last, submit }: { message: Message; last: boolean; submit: Submit }) {
  const styles = useStyles()
  const { busy } = usePreview().chats
  const { answer, status, visible, context, input } = message
  return (
    <Animated.View entering={rise(0)} style={styles.turn}>
      <View style={styles.question}>
        <Text selectable style={styles.questionText}>
          {input}
        </Text>
      </View>
      {context && <Text kind="small">{context.title}</Text>}
      {answer ? (
        <Animated.View entering={appear}>
          <Answer answer={answer} id={message.id} />
        </Animated.View>
      ) : (
        <Text style={styles.writing}>
          {status === 'stopped'
            ? (visible + ' … Reply stopped.').trim()
            : status === 'checking'
              ? 'Checking sample records…'
              : visible}
        </Text>
      )}
      {(answer || status === 'stopped') && <ReplyTools message={message} submit={submit} />}
      {last && answer?.follow && !busy && (
        <Chips>
          {answer.follow.map((question) => (
            <Chip key={question} onPress={() => submit(question)} style={styles.follow}>
              {question}
            </Chip>
          ))}
        </Chips>
      )}
    </Animated.View>
  )
}

function Intro({ context, submit }: { context: ChatContext | null; submit: Submit }) {
  const [more, setMore] = useState(false)
  const questions = context
    ? ['Explain this selection', examples[1], examples[3]]
    : more
      ? [...examples, 'Monthly review', 'Simulate error']
      : examples.slice(1, 4)
  return (
    <Animated.View entering={rise(0)} style={{ gap: 10, paddingTop: 18 }}>
      <Text kind="headline" accessibilityRole="header">
        {context ? 'What would you like to understand?' : 'Where did your money go?'}
      </Text>
      <Text color="muted" style={{ marginBottom: 8 }}>
        Ask about spending, check a bill or try a plan. Answers here are scripted, from sample data.
      </Text>
      <Examples onPage list={questions.map((title) => ({ title, onPress: () => submit(title) }))} />
      {!context && <TextButton onPress={() => setMore(!more)}>{more ? 'Fewer examples' : 'More examples'}</TextButton>}
    </Animated.View>
  )
}

function Composer({ submit }: { submit: Submit }) {
  const styles = useStyles()
  const { scheme, colors: c } = useTheme()
  const { thread, patch, busy, stop } = usePreview().chats
  const [active, setActive] = useState(false)
  const { draft, context } = thread
  return (
    <View style={{ gap: 8 }}>
      {context && (
        <Chip
          after="close"
          label={'Remove ' + context.title}
          onPress={() => patch({ context: null })}
          style={styles.context}
        >
          {context.title}
        </Chip>
      )}
      <View style={[styles.field, active && { borderColor: c.accentText }]}>
        <TextInput
          accessibilityLabel="Ask a question"
          placeholder="Ask about the sample money"
          placeholderTextColor={c.muted}
          selectionColor={c.accent}
          cursorColor={c.accent}
          keyboardAppearance={scheme}
          maxFontSizeMultiplier={1.25}
          multiline
          // Browsers start at two lines. Phones fit the text by themselves.
          rows={Platform.select({ web: 1 })}
          maxLength={1500}
          returnKeyType="send"
          submitBehavior="submit"
          value={draft}
          onChangeText={(text) => patch({ draft: text })}
          onSubmitEditing={() => !busy && submit()}
          onFocus={() => setActive(true)}
          onBlur={() => setActive(false)}
          style={styles.input}
        />
        {busy ? (
          <Button size="small" onPress={stop}>
            Stop
          </Button>
        ) : (
          <IconButton
            icon="up"
            label="Send"
            haptic="tap"
            disabled={!draft.trim()}
            background={c.action}
            color={c.onAction}
            onPress={() => submit()}
          />
        )}
      </View>
    </View>
  )
}

/** Ask about the sample money. `question` is one typed before the preview was open. */
export function Chat({ question }: { question?: string }) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const { chats, panel, top, prefs, active } = usePreview()
  const { insets, gutter } = useLayout()
  const typing = useKeyboard() > 0
  const { thread, busy } = chats
  const [away, setAway] = useState(false)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const last = thread.messages.at(-1)
  const status = last?.status

  const toLatest = () => {
    setAway(false)
    scroll.current?.scrollToEnd()
  }
  const submit: Submit = (text, retry) => {
    setAway(false)
    chats.send(text ?? thread.draft, retry)
  }
  const start = useEffectEvent(() => question && chats.create(null, question))
  useEffect(() => void start(), [question])
  // A question typed on another screen is asked as soon as its chat is open.
  const askWaiting = useEffectEvent(() => thread.question && submit(thread.question))
  useEffect(() => {
    const timer = setTimeout(() => askWaiting(), 0)
    return () => clearTimeout(timer)
  }, [thread.id, active])
  useEffect(() => {
    if (status === 'checking') AccessibilityInfo.announceForAccessibility('Preparing answer')
    if (status === 'done') AccessibilityInfo.announceForAccessibility('Reply ready')
  }, [status])

  const edges = { paddingLeft: Math.max(gutter, 10) + insets.left, paddingRight: Math.max(gutter, 10) + insets.right }
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={top} style={styles.screen}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <View style={[styles.column, edges]}>
        <View style={styles.head}>
          <IconButton icon="left" label="Back" onPress={() => goBack('Ask', 'Home', '/preview')} />
          <Text kind="title" accessibilityRole="header" style={styles.fill}>
            Ask
          </Text>
          <TextButton onPress={() => panel({ view: 'history' })} style={{ alignSelf: 'center' }}>
            History
          </TextButton>
          <IconButton icon="plus" label="New chat" onPress={() => chats.create()} />
        </View>
        {prefs.hidden ? null : (
          <ScrollView
            ref={scroll}
            style={styles.fill}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={100}
            onScroll={({ nativeEvent: { contentSize, contentOffset, layoutMeasurement } }) =>
              setAway(contentSize.height - layoutMeasurement.height - contentOffset.y > 90)
            }
            // New words keep the end in view, unless someone has scrolled back to read.
            onContentSizeChange={() => last && !away && scroll.current?.scrollToEnd()}
          >
            {last ? (
              thread.messages.map((message) => (
                <Turn key={message.id} message={message} last={message === last} submit={submit} />
              ))
            ) : (
              <Intro key={thread.id} context={thread.context} submit={submit} />
            )}
          </ScrollView>
        )}
        <View style={{ paddingTop: 8, paddingBottom: typing ? 10 : Math.max(14, insets.bottom) }}>
          {away && !!last && (
            <Animated.View entering={appear} style={styles.jump}>
              <Button tone="primary" size="small" icon="down" onPress={toLatest}>
                {busy ? 'Follow the reply' : 'Latest reply'}
              </Button>
            </Animated.View>
          )}
          <Composer submit={submit} />
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

const useStyles = createStyles((c) => ({
  fill: { flex: 1, minWidth: 0 },
  screen: { flex: 1, backgroundColor: c.canvas },
  column: { flex: 1, width: '100%', maxWidth: 780, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 60 },
  messages: { paddingHorizontal: 10, paddingBottom: 20 },
  turn: { gap: 12, marginTop: 18, marginBottom: 14 },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderBottomRightRadius: 6,
    backgroundColor: c.action,
  },
  questionText: { color: c.onAction, fontFamily: fonts.medium },
  writing: { fontSize: 17, lineHeight: 25 },
  follow: { paddingVertical: 10, maxWidth: '100%' },
  context: { alignSelf: 'flex-start', maxWidth: '100%', paddingVertical: 10 },
  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    minHeight: 60,
    padding: 6,
    paddingLeft: 18,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: c.raisedMore,
    backgroundColor: c.card,
  },
  input: {
    flex: 1,
    minWidth: 0,
    maxHeight: 132,
    paddingTop: 11,
    paddingBottom: 9,
    color: c.ink,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    ...noOutline,
  },
  jump: { position: 'absolute', top: -48, alignSelf: 'center' },
}))
