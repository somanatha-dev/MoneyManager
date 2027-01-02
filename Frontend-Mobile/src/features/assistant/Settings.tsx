import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Field, Form, Message, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { forgetCommand, rememberCommand } from '@/domain/commands.js'
import { useApp } from '@/state/app'
import type { Hint } from '@/types'
import { AIOffer } from './ai'
import { useConnected } from './connected'
import { useCategoryOptions } from './EntryRows'
import { Box } from './parts'
import type { AssistantSettings } from './types'
import { useChange } from './useChange'
import { aiLeft, switchedOff, whyNot } from './words.js'

type ChoiceProps = { name: keyof AssistantSettings; title: string; text?: string; first?: boolean }

function Choice({ name, title, text, first }: ChoiceProps) {
  const { settings, chats } = useConnected()
  const on = !!settings[name]
  return (
    <RowItem
      first={first}
      title={title}
      text={text}
      style={styles.row}
      end={<Switch on={on} label={title} change={() => void chats.set({ [name]: !on })} />}
    />
  )
}

/** Asked once before anything may leave the server, and again after it was switched off. */
function Consent({ done }: { done: () => void }) {
  const { chats } = useConnected()
  return (
    <Box title="Before you switch this on">
      <Text>
        For open questions and insights, the server sends your question and a summary to Groq, a company that runs AI
        models. The summary has totals: what you earned, spent, kept and owe, your cash and limit, and your categories
        and savings goals with their names. So that AI knows what you talked about, your last five questions of today go
        along with their answers. When AI reads a sentence, or suggests a category or an icon, it gets those words and
        the names of your categories. Your list of entries is never sent.
      </Text>
      <Text>
        Your own name, the names of people you borrowed from, and account and phone numbers are taken out first. Any
        other name that you type is sent with your words, so leave it out if it is private.
      </Text>
      <Text>
        AI also looks for insights, categories and icons by itself while you use the app. You can switch that off
        separately. Every amount is still worked out here. Groq says that it does not keep requests, except for up to 30
        days when it looks into misuse. The app only uses its free plan.
      </Text>
      <Buttons>
        <Button grow onPress={done}>
          Not now
        </Button>
        <Button grow tone="primary" onPress={async () => (await chats.set({ cloud: true })) && done()}>
          Switch on
        </Button>
      </Buttons>
    </Box>
  )
}

function CloudChoice() {
  const { settings, chats, info, state } = useConnected()
  const [asking, ask] = useState(false)
  const { ready, reason } = info!.cloud
  return (
    <>
      <RowItem
        title="Use AI"
        text={
          settings.cloud && !ready
            ? switchedOff(info) || whyNot(reason)
            : [
                'Answers open questions, explains changes, finds insights, and picks categories and icons.',
                aiLeft(info),
              ]
                .filter(Boolean)
                .join(' ')
        }
        style={styles.row}
        end={
          <Switch
            on={!!settings.cloud}
            label="Use AI"
            change={() => (settings.cloud ? void chats.set({ cloud: false }) : ask(!asking))}
          />
        }
      />
      {!settings.cloud && !asking && (state === 'missing' || state === 'switched') && <AIOffer />}
      {asking && !settings.cloud && <Consent done={() => ask(false)} />}
      {settings.cloud && (
        <Choice
          name="automatic"
          title="Suggest by itself"
          text="Finds insights when you open Home or Reports, and picks a category or an icon when you type a new name. Without this, AI only works when you tap."
        />
      )}
    </>
  )
}

function Remembered({ hint }: { hint: Hint }) {
  const { db } = useApp()
  const change = useChange()
  const categories = useCategoryOptions()
  const { id, words, cat } = hint
  const archived = db.cats.find((item) => item.id === cat)?.archived
  return (
    <View style={styles.hint}>
      <Field
        label={words}
        hint={archived ? 'This category is archived, so it is not suggested.' : undefined}
        style={{ flex: 1 }}
      >
        <Select
          label={'Category for ' + words}
          value={cat}
          options={categories(cat)}
          change={(next) => change(rememberCommand({ id, words, cat: next }), `“${words}” changed.`)}
        />
      </Field>
      <TextButton
        label={'Forget ' + words}
        onPress={() => change(forgetCommand(id), `“${words}” is forgotten.`)}
        style={{ minHeight: 52 }}
      >
        Forget
      </TextButton>
    </View>
  )
}

export function Settings() {
  const { db, error } = useApp()
  const { info, settings, chats, panel } = useConnected()
  const { hints = [] } = db
  if (!info)
    return (
      <Sheet title="Assistant">
        <Form>
          <Message>{error}</Message>
          <Text>The assistant’s settings could not be loaded.</Text>
          <Button tone="primary" onPress={() => void chats.load()}>
            Try again
          </Button>
        </Form>
      </Sheet>
    )
  return (
    <Sheet title="Assistant">
      <Form gap={20}>
        <Text color="muted">
          Answers are worked out from your own entries on this app’s server. Nothing is ever changed without your
          confirmation.
        </Text>
        <Message>{error}</Message>
        <View>
          <Choice
            first
            name="on"
            title="Assistant"
            text={settings.on ? '' : 'The chat and all suggestions are switched off.'}
          />
          {settings.on && (
            <>
              <CloudChoice />
              <Choice
                name="history"
                title="Save my chats"
                text="Off means that new chats are not saved. Chats you already have stay until you delete them."
              />
              <Choice name="suggest" title="Category suggestions" />
              <Choice name="observe" title="Observations on Home" />
              <Choice name="repeats" title="Point out payments that repeat" />
            </>
          )}
          <RowItem title="Your chats" arrow onPress={() => panel({ view: 'history' })} style={styles.row} />
        </View>
        <View style={{ gap: 6 }}>
          <Text kind="headingSmall" accessibilityRole="header">
            Remembered categories
          </Text>
          {!hints.length && <Text kind="sub">Choose a category for an entry, then tap “Remember” to see it here.</Text>}
          {hints.map((hint) => (
            <Remembered key={hint.id} hint={hint} />
          ))}
        </View>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 56 },
  hint: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
})
