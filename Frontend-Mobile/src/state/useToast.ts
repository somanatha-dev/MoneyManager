import { useEffect, useState } from 'react'
import type { Toast } from './app'

/** A message leaves by itself. One with Undo stays longer, and the clock waits for open sheets. */
export function useToast(sheetOpen: boolean) {
  const [toast, setToast] = useState<Toast | null>(null)
  useEffect(() => {
    if (!toast || sheetOpen) return
    const timer = setTimeout(() => setToast(null), toast.previous || toast.undo ? 12000 : 5500)
    return () => clearTimeout(timer)
  }, [toast, sheetOpen])
  return [toast, setToast] as const
}
