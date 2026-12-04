import { useEffect, useRef, type ReactNode } from 'react'

import { cn } from '@/design'

export interface ChatPanelProps {
  /** True while the panel floats above the page instead of taking its grid column. */
  overlay: boolean
  /** S09 drops its thread and composer in here; the shell keeps the frame so the panel's
   *  open/close behaviour is written once rather than once per feature. */
  children: ReactNode
}

/** The right column of the prototype (`aside.ai`) — the frame and nothing else. The header and
 *  what Sage is looking at belong to the coach panel that fills it; drawing them here too
 *  rendered two stacked headers with contradicting status lines. */
export function ChatPanel({ overlay, children }: ChatPanelProps) {
  const panelRef = useRef<HTMLElement>(null)

  // Opening the overlay hides the page behind a scrim, so focus has to follow the panel
  // or the next Tab would walk through content the user can no longer see.
  useEffect(() => {
    if (!overlay) return
    panelRef.current?.focus()
  }, [overlay])

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label="Chat with Sage"
      className={cn(
        'ck-sage flex min-h-0 min-w-0 flex-col overflow-hidden bg-background outline-none',
        overlay
          ? 'fixed inset-y-0 right-0 z-60 w-[min(420px,100vw)] animate-in border-l shadow-[-24px_0_60px_rgba(0,0,0,0.35)] duration-200 slide-in-from-right'
          : 'relative',
      )}
    >
      {children}
    </aside>
  )
}
