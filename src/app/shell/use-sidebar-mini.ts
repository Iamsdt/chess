import { useCallback, useState } from 'react'

import { readStoredNavState, writeStoredNavState } from './nav-storage'

import type { ScreenLayout } from '../screens'

export interface SidebarMini {
  readonly isMini: boolean
  readonly toggle: () => void
}

interface Pin {
  readonly screenId: string
  readonly isMini: boolean
}

/**
 * Whether the sidebar is the 236px column or the 64px icon rail.
 *
 * Page screens follow the user's saved choice. Board screens start as the rail so the board
 * keeps its width, whatever was saved; expanding it there lasts for that page only (the
 * prototype's `NAV_PIN`) and never overwrites the saved choice for the other screens.
 */
export function useSidebarMini(screenId: string, layout: ScreenLayout): SidebarMini {
  const [saved, setSaved] = useState<boolean>(() => readStoredNavState() === 'mini')
  const [pin, setPin] = useState<Pin | null>(null)

  // Leaving the page forgets its expansion; re-derived in render so nothing paints stale.
  if (pin !== null && pin.screenId !== screenId) setPin(null)

  const onBoard = layout === 'board'
  const pinned = pin !== null && pin.screenId === screenId ? pin.isMini : undefined
  const isMini = onBoard ? (pinned ?? true) : saved

  const toggle = useCallback(() => {
    const next = !isMini
    if (onBoard) {
      setPin({ screenId, isMini: next })
      return
    }
    setSaved(next)
    writeStoredNavState(next ? 'mini' : 'full')
  }, [isMini, onBoard, screenId])

  return { isMini, toggle }
}
