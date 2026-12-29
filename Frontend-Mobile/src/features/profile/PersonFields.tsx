import { Field, Input } from '@/components/fields'

type Details = { name: string; email: string; phone: string }
type FieldsProps = {
  value: Details
  change: (patch: Partial<Details>) => void
  hints: { email: string; phone: string }
  /** The email is only shown. */
  fixedEmail?: boolean
  autoFocus?: boolean
}

/** Name, email and mobile number of someone else. */
export function PersonFields({ value, change, hints, fixedEmail, autoFocus }: FieldsProps) {
  return (
    <>
      <Field label="Name">
        <Input
          label="Name"
          autoFocus={autoFocus}
          value={value.name}
          maxLength={60}
          autoCapitalize="words"
          autoComplete="off"
          returnKeyType="done"
          change={(name) => change({ name })}
        />
      </Field>
      <Field label="Email" hint={hints.email}>
        <Input
          label="Email"
          value={value.email}
          maxLength={120}
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          returnKeyType="done"
          editable={!fixedEmail}
          change={(email) => change({ email })}
        />
      </Field>
      <Field label="Mobile number" hint={hints.phone}>
        <Input
          label="Mobile number"
          value={value.phone}
          maxLength={20}
          inputMode="tel"
          autoComplete="off"
          placeholder="98765 43210"
          returnKeyType="done"
          change={(phone) => change({ phone })}
        />
      </Field>
    </>
  )
}
