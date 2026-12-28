import * as Clipboard from 'expo-clipboard'
import { useState, type ComponentProps } from 'react'
import { Button } from '@/components/buttons'

type CopyProps = Omit<ComponentProps<typeof Button>, 'onPress' | 'icon'> & {
  /** What to copy, or a way to get it. */
  text: string | (() => Promise<string>)
  /** Hears what went wrong on the way. */
  fail?: (message: string) => void
}

/** Copies `text` and says so. */
export function CopyButton({ text, fail, children, ...props }: CopyProps) {
  const [copied, setCopied] = useState<boolean | null>(null)
  async function copy() {
    let found = text
    try {
      if (typeof found === 'function') found = await found()
    } catch (error) {
      return fail?.((error as Error).message)
    }
    try {
      setCopied(await Clipboard.setStringAsync(found))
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
