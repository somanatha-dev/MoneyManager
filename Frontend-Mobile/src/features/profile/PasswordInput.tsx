import { useState, type ComponentProps } from 'react'
import { IconButton } from '@/components/buttons'
import { Input } from '@/components/fields'
import { useColors } from '@/theme/ThemeProvider'

/** A password with a button that shows it. */
export function PasswordInput(props: ComponentProps<typeof Input>) {
  const { muted } = useColors()
  const [shown, show] = useState(false)
  return (
    <Input
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={128}
      {...props}
      secureTextEntry={!shown}
      box={{ paddingRight: 4 }}
      end={
        <IconButton
          icon={shown ? 'eyeOff' : 'eye'}
          label={shown ? 'Hide password' : 'Show password'}
          color={muted}
          onPress={() => show(!shown)}
        />
      }
    />
  )
}
