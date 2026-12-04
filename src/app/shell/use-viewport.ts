import { useSyncExternalStore } from 'react'

import { SHELL_BREAKPOINTS } from './breakpoints'

/** Width used before the first client measurement — wide enough that the desktop shell,
 *  not the mobile one, is what renders first in a non-browser environment. */
const FALLBACK_WIDTH = 1440

function subscribe(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => {
    window.removeEventListener('resize', onChange)
  }
}

function currentWidth(): number {
  return window.innerWidth
}

function fallbackWidth(): number {
  return FALLBACK_WIDTH
}

/** The live viewport width. `useSyncExternalStore` so the first paint already has the
 *  real width instead of a mobile-then-desktop flicker on every mount. */
export function useViewportWidth(): number {
  return useSyncExternalStore(subscribe, currentWidth, fallbackWidth)
}

export interface ShellViewport {
  readonly width: number
  /** Sidebar hidden, tab bar shown (below 1024px). */
  readonly isMobile: boolean
  /** Sage floats over the page with a scrim instead of taking a grid column (below 1280px). */
  readonly isOverlayChat: boolean
}

/** Resolves the prototype's layout rules for a viewport width. Whether the sidebar is the
 *  full column or the icon rail is a user choice, not a width rule; see `useSidebarMini`. */
export function resolveViewport(width: number): ShellViewport {
  return {
    width,
    isMobile: width <= SHELL_BREAKPOINTS.tabBar,
    isOverlayChat: width <= SHELL_BREAKPOINTS.overlayChat,
  }
}

export function useShellViewport(): ShellViewport {
  return resolveViewport(useViewportWidth())
}
