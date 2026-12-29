import * as Clipboard from 'expo-clipboard'
import { useState, type ComponentProps } from 'react'
import { Button } from '@/components/buttons'

type CopyProps = Omit<ComponentProps<typeof Button>, 'onPress' | 'icon'> & { text: string }

/** Copies `text` and says so. */
export function CopyButton({ text, children, ...props }: CopyProps) {
  const [copied, setCopied] = useState<boolean | null>(null)
  async function copy() {
    try {
      setCopied(await Clipboard.setStringAsync(text))
    } catch {
      setCopied(false)
    }
  }
  return (
    <Button {...props} icon={copied ? 'check' : 'copy'} accessibilityLiveRegion="polite" onPress={copy}>
      {copied ? 'Copied' : copied === false ? 'Copy it by hand' : children}
    </Button>
  )
}
