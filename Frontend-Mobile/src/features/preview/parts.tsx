import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Pair } from '@/components/cards'
import { AmountInput, Field, type InputProps } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { money } from '@/domain/model.js'
import { InsetColors, useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { usePreview } from './usePreview'

export function Amount({ label, ...props }: InputProps) {
  return (
    <Field label={label} style={styles.fill}>
      <AmountInput label={label} {...props} />
    </Field>
  )
}

export function Figure({ label, value }: { label: string; value?: number | null }) {
  return <Pair name={label} value={value == null ? 'Not set' : money(value)} />
}

/** One entry or bill of a proposal, with a way to leave it out. */
export function Box({ title, remove, children }: { title?: string; remove?: () => void; children: ReactNode }) {
  const { raised } = useColors()
  return (
    <View style={[styles.box, { backgroundColor: raised }]}>
      <InsetColors>
        {title && (
          <View style={styles.boxHead}>
            <Text kind="headingSmall" style={styles.fill}>
              {title}
            </Text>
            {remove && <TextButton onPress={remove}>Remove</TextButton>}
          </View>
        )}
        {children}
      </InsetColors>
    </View>
  )
}

/** The one figure a proposal is about. */
export function Highlight({ above, children, below }: { above?: string; children: string; below?: string }) {
  const { accentSoft } = useColors()
  return (
    <View style={[styles.highlight, { backgroundColor: accentSoft }]}>
      {above && (
        <Text kind="sub" color="ink">
          {above}
        </Text>
      )}
      <Text style={display(24, -0.025)}>{children}</Text>
      {below && (
        <Text kind="sub" color="ink">
          {below}
        </Text>
      )}
    </View>
  )
}

type Example = { title: string; onPress: () => void }

export function Examples({ list, icon = 'arrow', onPage }: { list: Example[]; icon?: string; onPage?: boolean }) {
  const c = useColors()
  return (
    <View style={{ gap: 6 }}>
      {list.map(({ title, onPress }) => (
        <Press
          key={title}
          label={title}
          haptic="select"
          shrink={0.98}
          onPress={onPress}
          style={[styles.example, { backgroundColor: onPage ? c.card : c.raised }]}
        >
          <Text style={styles.fill}>{title}</Text>
          <Icon name={icon} size={17} color={c.accentText} />
        </Press>
      ))}
    </View>
  )
}

export function DescribeButton({ view, children }: { view: 'entries' | 'bills' | 'setup'; children: string }) {
  const { panel } = usePreview()
  return (
    <TextButton icon="spark" onPress={() => panel({ view })}>
      {children}
    </TextButton>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  box: { gap: 14, padding: 16, borderRadius: 24 },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  highlight: { gap: 4, padding: 16, borderRadius: 24 },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 22,
  },
})
