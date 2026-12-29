import * as Clipboard from 'expo-clipboard'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react'
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { Button, Chip, Chips, IconButton, Links, TextButton } from '@/components/buttons'
import { noOutline } from '@/components/fields'
import { Text } from '@/components/Text'
import { useKeyboard } from '@/lib/useKeyboard'
import { appear, rise } from '@/theme/motion'
import { createStyles, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { Waiting } from './ai'
import { Examples } from './parts'
import type { ChatView, TurnMessage } from './types'
import type { Assistant } from './useAssistant.js'

// The chat page. What it says and does is in `view`.

type Turns = { view: ChatView; busy: boolean; submit: (text?: string, retry?: TurnMessage) => void }

function ReplyTools({ message, view, busy, submit }: Turns & { message: TurnMessage }) {
  const { muted, accentText } = useTheme().colors
  const [notice, setNotice] = useState('')
  const [rating, setRating] = useState(message.useful ?? null)
  const again = !busy && view.again(message)
  function rate(useful: boolean) {
    setRating(useful)
    setNotice(view.noted)
    view.rate?.(message, useful)
  }
  async function copy() {
    const copied = await Clipboard.setStringAsync(view.copy(message)).catch(() => false)
    setNotice(copied ? 'Copied' : 'Could not copy. Hold the text to select it.')
  }
  const button = (title: string, onPress: () => void, on = false) => (
    <TextButton key={title} selected={on} color={on ? accentText : muted} onPress={onPress}>
      {title}
    </TextButton>
  )
  return (
    <Links>
      {!busy && view.deeper?.(message) && (
        <TextButton icon="spark" onPress={() => view.askAI?.(message)}>
          Ask AI instead
        </TextButton>
      )}
      {again && button(again, () => submit(message.input, message))}
      {message.answer && (
        <>
          {button('Copy', copy)}
          {button('Useful', () => rate(true), rating === true)}
          {button('Not useful', () => rate(false), rating === false)}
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

type TurnProps = Turns & {
  message: TurnMessage
  last: boolean
  onLayout?: (event: LayoutChangeEvent) => void
}

function Turn({ message, last, onLayout, ...turns }: TurnProps) {
  const styles = useStyles()
  const { view, busy, submit } = turns
  const { answer, status, input } = message
  const { Answer } = view
  return (
    <Animated.View entering={rise(0)} onLayout={onLayout} style={styles.turn}>
      <View style={styles.question}>
        <Text selectable style={styles.questionText}>
          {input}
        </Text>
      </View>
      {answer ? (
        <Animated.View entering={appear}>
          <Answer message={message} last={last} submit={submit} />
        </Animated.View>
      ) : status === 'checking' ? (
        <Waiting>{view.waiting(message)}</Waiting>
      ) : (
        <Text style={styles.writing}>{view.waiting(message)}</Text>
      )}
      {(answer || ['stopped', 'error'].includes(status)) && <ReplyTools message={message} {...turns} />}
      {last && !!answer?.follow?.length && !busy && (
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

function Intro({ view, submit }: Pick<Turns, 'view' | 'submit'>) {
  const [open, setOpen] = useState(false)
  const { title, lede, first, more = [], foot } = view.intro
  const questions = open ? [...first, ...more] : first
  return (
    <Animated.View entering={rise(0)} style={{ gap: 10, paddingTop: 18 }}>
      <Text kind="headline" accessibilityRole="header">
        {title}
      </Text>
      <Text color="muted" style={{ marginBottom: 8 }}>
        {lede}
      </Text>
      <Examples onPage list={questions.map((question) => ({ title: question, onPress: () => submit(question) }))} />
      {more.length > 0 && (
        <TextButton onPress={() => setOpen(!open)}>{open ? 'Fewer examples' : 'More examples'}</TextButton>
      )}
      {foot}
    </Animated.View>
  )
}

function Composer({ view, chats, submit }: Pick<Turns, 'view' | 'submit'> & { chats: Assistant }) {
  const styles = useStyles()
  const { scheme, colors: c } = useTheme()
  const [focused, setFocused] = useState(false)
  const { thread, patch, busy, stop } = chats
  const { draft } = thread
  return (
    <View style={{ gap: 8 }}>
      {view.chips.length > 0 && (
        <View accessibilityLabel="What this is about" style={styles.context}>
          {view.chips.map(({ label, remove }) => (
            <Chip key={label} after="close" label={'Remove ' + label} onPress={remove} style={styles.chip}>
              {label}
            </Chip>
          ))}
        </View>
      )}
      <View style={[styles.field, focused && { borderColor: c.accentText }]}>
        <TextInput
          accessibilityLabel="Ask a question"
          placeholder={view.placeholder}
          placeholderTextColor={c.muted}
          selectionColor={c.accent}
          cursorColor={c.accent}
          keyboardAppearance={scheme}
          maxFontSizeMultiplier={1.25}
          multiline
          // Browsers start at two lines. Phones fit the text by themselves.
          rows={Platform.select({ web: 1 })}
          maxLength={view.longest}
          returnKeyType="send"
          submitBehavior="submit"
          value={draft}
          onChangeText={(text) => patch({ draft: text })}
          onSubmitEditing={() => !busy && submit()}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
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

type ChatProps = { view: ChatView; chats: Assistant; back: () => void; history: () => void }

export function Chat({ view, chats, back, history }: ChatProps) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const { insets, gutter } = useLayout()
  const typing = useKeyboard() > 0
  const { thread, busy } = chats
  const [away, setAway] = useState(false)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const sizes = useRef({ all: 0, shown: 0, turn: 0 })
  /** Until when the list is still moving to where it was sent. */
  const moving = useRef(0)
  const last = thread.messages.at(-1)
  const status = last?.status

  /** Where the newest question starts, or as far down as it goes. A long answer is then read from its first line. */
  const latest = () => Math.max(0, Math.min(sizes.current.turn, sizes.current.all - sizes.current.shown))
  function follow() {
    moving.current = Date.now() + 450
    scroll.current?.scrollTo({ y: latest() })
  }
  function toLatest() {
    setAway(false)
    follow()
  }
  function measured(change: Partial<typeof sizes.current>) {
    Object.assign(sizes.current, change)
    // New words keep the reply in view, unless someone has scrolled back to read.
    if (last && !away) follow()
  }
  function submit(text?: string, retry?: TurnMessage) {
    setAway(false)
    view.send(text ?? thread.draft, retry)
  }
  // A question typed on another screen is asked as soon as its chat is open.
  const askWaiting = useEffectEvent(() => thread.question && submit(thread.question))
  useEffect(() => {
    const timer = setTimeout(() => askWaiting(), 0)
    return () => clearTimeout(timer)
  }, [thread.id, thread.question])
  useEffect(() => {
    if (status === 'checking') AccessibilityInfo.announceForAccessibility('Preparing answer')
    if (status === 'done') AccessibilityInfo.announceForAccessibility('Reply ready')
  }, [status])

  const edges = { paddingLeft: Math.max(gutter, 10) + insets.left, paddingRight: Math.max(gutter, 10) + insets.right }
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <View style={[styles.column, edges]}>
        <View style={styles.head}>
          <IconButton icon="left" label="Back" onPress={back} />
          <Text kind="title" accessibilityRole="header" style={styles.fill}>
            Ask
          </Text>
          {view.status}
          <TextButton onPress={history} style={{ alignSelf: 'center' }}>
            History
          </TextButton>
          <IconButton icon="plus" label="New chat" onPress={() => chats.create()} />
        </View>
        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={100}
          onLayout={({ nativeEvent }) => measured({ shown: nativeEvent.layout.height })}
          onContentSizeChange={(_, all) => measured({ all })}
          onScrollBeginDrag={() => {
            moving.current = 0
          }}
          onScroll={({ nativeEvent: { contentOffset } }) => {
            if (Date.now() > moving.current) setAway(contentOffset.y < latest() - 55)
          }}
        >
          {view.above}
          {last
            ? thread.messages.map((message) => (
                <Turn
                  key={message.id || message.key}
                  {...{ message, view, busy, submit }}
                  last={message === last}
                  onLayout={
                    message === last ? ({ nativeEvent }) => measured({ turn: nativeEvent.layout.y }) : undefined
                  }
                />
              ))
            : !view.above && <Intro key={thread.id} view={view} submit={submit} />}
        </ScrollView>
        <View style={{ paddingTop: 8, paddingBottom: typing ? 10 : Math.max(14, insets.bottom) }}>
          {away && !!last && (
            <Animated.View entering={appear} style={styles.jump}>
              <Button tone="primary" size="small" icon="down" onPress={toLatest}>
                {busy ? 'Follow the reply' : 'Latest reply'}
              </Button>
            </Animated.View>
          )}
          <Composer {...{ view, chats, submit }} />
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
  context: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { maxWidth: '100%', paddingVertical: 10 },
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
