import { useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react'
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { caretIn, grouped, label as dateLabel, twelve, typeAmount } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Option } from '@/state/sheets'
import { createStyles, useColors, useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { Enter } from './Enter'
import { IconButton } from './buttons'
import { Icon } from './Icon'
import { Press } from './Press'
import { useShowField } from './Sheet'
import { Text } from './Text'

/** Stacks the parts of a form. */
export function Form({
  children,
  gap = 16,
  style,
}: {
  children: ReactNode
  gap?: number
  style?: StyleProp<ViewStyle>
}) {
  return <View style={[{ gap }, style]}>{children}</View>
}

export function Field({
  label,
  hint,
  children,
  style,
}: {
  label: string
  hint?: string
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[shapes.field, style]}>
      <Text kind="label">{label}</Text>
      {children}
      {hint && <Text kind="small">{hint}</Text>}
    </View>
  )
}

/** Two fields side by side. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <View style={shapes.pair}>{children}</View>
}

export type InputProps = Omit<TextInputProps, 'onChange' | 'style'> & {
  label: string
  change: (text: string) => void
  /** Draws attention to a missing answer. */
  missing?: boolean
  ref?: Ref<ComponentRef<typeof TextInput>>
  style?: TextInputProps['style']
  start?: ReactNode
  end?: ReactNode
  box?: StyleProp<ViewStyle>
}

/** A text field with a ring while it is in use. */
export function Input({ label, change, missing, style, start, end, box, onFocus, onBlur, ref, ...props }: InputProps) {
  const styles = useStyles()
  const { scheme, colors } = useTheme()
  const [active, setActive] = useState(false)
  const holder = useRef<ComponentRef<typeof View>>(null)
  const showField = useShowField()
  return (
    <View
      ref={holder}
      collapsable={false}
      style={[styles.box, box, active && styles.active, missing && !active && styles.missing]}
    >
      {start}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        keyboardAppearance={scheme}
        maxFontSizeMultiplier={1.25}
        autoCorrect={false}
        onChangeText={change}
        onFocus={(event) => {
          setActive(true)
          showField(holder)
          onFocus?.(event)
        }}
        onBlur={(event) => {
          setActive(false)
          onBlur?.(event)
        }}
        style={[styles.input, style]}
        {...props}
      />
      {end}
    </View>
  )
}

/** Room for a few sentences. */
export const LongInput = (props: InputProps) => (
  <Input
    multiline
    autoCapitalize="sentences"
    box={{ minHeight: 120, alignItems: 'flex-start' }}
    style={{ minHeight: 112, paddingVertical: 12, lineHeight: 22, textAlignVertical: 'top' }}
    {...props}
  />
)

/**
 * An amount, with commas in it while it is typed. Whoever uses it only ever sees the number without them. While amounts
 * are hidden there are no commas, because the dots would show where they are.
 */
export function AmountInput({
  value = '',
  change,
  placeholder = '0.00',
  big,
  ...props
}: InputProps & { big?: boolean }) {
  const { prefs } = useApp()
  const shown = prefs.hidden ? value : grouped(value)
  // At the end the phone keeps the cursor by itself. In the middle it would end up beside the wrong digit.
  const [caret, setCaret] = useState<number | null>(null)
  function type(text: string) {
    const typed = typeAmount(value, text, caretIn(shown, text))
    setCaret(prefs.hidden || typed.caret === grouped(typed.raw).length ? null : typed.caret)
    change(typed.raw)
  }
  return (
    <Input
      {...props}
      box={big && shapes.bigBox}
      start={<Text style={big ? shapes.bigRupee : shapes.rupee}>₹</Text>}
      value={shown}
      placeholder={placeholder}
      secureTextEntry={prefs.hidden}
      inputMode="decimal"
      // Up to ten digits with their commas, and the paise
      maxLength={18}
      selection={caret === null ? undefined : { start: caret, end: caret }}
      onSelectionChange={() => setCaret(null)}
      change={type}
      style={big ? shapes.bigAmount : shapes.amount}
    />
  )
}

function Picker({
  label,
  text,
  onPress,
  missing,
  icon,
}: {
  label: string
  text: string
  onPress: () => void
  missing?: boolean
  icon: string
}) {
  const styles = useStyles()
  const { muted } = useColors()
  return (
    <Press
      shrink={0.985}
      label={label + ', ' + text}
      onPress={onPress}
      style={[styles.box, styles.picker, missing && styles.missing]}
    >
      <Text numberOfLines={1} style={shapes.fill}>
        {text}
      </Text>
      <Icon name={icon} size={18} color={muted} />
    </Press>
  )
}

type DateFieldProps = {
  label: string
  value: string
  change: (day: string) => void
  min?: string
  max?: string
  /** Leaves out the year, for narrow fields. */
  short?: boolean
  /** Can be cleared again. */
  optional?: boolean
}

export function DateField({ label, value, change, min, max, short, optional }: DateFieldProps) {
  const { open } = useApp()
  const text = value
    ? dateLabel(value, { weekday: 'short', day: 'numeric', month: 'short', ...(!short && { year: 'numeric' }) })
    : 'Choose a date'
  return (
    <Picker
      {...{ label, text }}
      icon="calendar"
      onPress={() => open('date', { title: label, value, min, max, optional, choose: change })}
    />
  )
}

/** A month, for settings that start in one. */
export function MonthField({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (month: string) => void
}) {
  const { open } = useApp()
  const text = value ? dateLabel(value + '-01', { month: 'long', year: 'numeric' }) : 'Choose a month'
  return (
    <Picker
      {...{ label, text }}
      icon="calendar"
      onPress={() => open('month', { title: label, value, choose: change })}
    />
  )
}

/** A day of the month, from 1 to 31. */
export function DayField({
  label,
  value,
  change,
  placeholder,
}: {
  label: string
  value: string
  change: (day: string) => void
  placeholder?: string
}) {
  return (
    <Input
      {...{ label, value, placeholder }}
      inputMode="numeric"
      maxLength={2}
      returnKeyType="done"
      change={(text) => change(text.replace(/\D/g, ''))}
    />
  )
}
export const isMonthDay = (text: string) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 31

export function TimeField({ label, value, change }: { label: string; value: string; change: (time: string) => void }) {
  const { open } = useApp()
  return (
    <Picker
      label={label}
      text={value ? twelve(value) : 'Choose a time'}
      icon="clock"
      onPress={() => open('time', { title: label, value, choose: change })}
    />
  )
}

type SelectProps = {
  label: string
  value: string
  options: Option[]
  change: (value: string) => void
  empty?: string
  missing?: boolean
}

export function Select({ label, value, options, change, empty = 'Choose', missing }: SelectProps) {
  const { open } = useApp()
  return (
    <Picker
      {...{ label, missing }}
      text={options.find((option) => option.value === value)?.title || empty}
      icon="down"
      onPress={() => open('choice', { title: label, value, options, choose: change })}
    />
  )
}

/** A search box for lists inside a sheet or card. */
export function FindField({ value, change, ...props }: InputProps & { value: string }) {
  const { muted } = useColors()
  return (
    <Input
      placeholder={props.label}
      returnKeyType="search"
      {...{ value, change }}
      box={shapes.find}
      start={<Icon name="search" color={muted} />}
      end={value ? <IconButton icon="close" size={18} label="Clear" onPress={() => change('')} /> : null}
      style={shapes.findText}
      {...props}
    />
  )
}

/** A message in the form itself: a problem, something to check, or what was just saved. */
export function Message({
  children,
  tone = 'danger',
}: {
  children?: string | null | false
  tone?: 'danger' | 'warn' | 'good' | 'calm'
}) {
  const c = useColors()
  if (!children) return null
  const [background, ink, icon] = {
    danger: [c.dangerSoft, c.danger, 'alert'],
    warn: [c.warnSoft, c.warn, 'alert'],
    good: [c.goodSoft, c.good, 'check'],
    calm: [c.card, c.muted, 'wifi'],
  }[tone]
  return (
    <Enter
      as="appear"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[shapes.message, { backgroundColor: background }]}
    >
      <Icon name={icon} color={ink} />
      <Text kind="label" style={[shapes.fill, { color: ink }]}>
        {children}
      </Text>
    </Enter>
  )
}

/** The box around a field shows focus, so browsers should not add their own ring. */
export const noOutline = Platform.select({ web: { outlineStyle: 'none' } as object })

const shapes = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  field: { gap: 6, minWidth: 0 },
  pair: { flexDirection: 'row', gap: 10 },
  rupee: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 24 },
  amount: { fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.36 },
  bigBox: { minHeight: 84, paddingHorizontal: 20, borderRadius: 26 },
  bigRupee: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36 },
  bigAmount: { minHeight: 80, fontFamily: fonts.display, fontSize: 46, letterSpacing: -2 },
  find: { borderRadius: 26, paddingRight: 6 },
  findText: { paddingLeft: 4 },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 18,
  },
})
const useStyles = createStyles((c) => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: c.raised,
  },
  picker: { paddingVertical: 6 },
  active: { borderColor: c.accentText },
  missing: { borderColor: c.danger },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    padding: 0,
    color: c.ink,
    fontFamily: fonts.regular,
    fontSize: 16,
    ...noOutline,
  },
}))
