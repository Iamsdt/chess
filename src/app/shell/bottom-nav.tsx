import { Link } from '@tanstack/react-router'

import { MoreIcon } from '@/design/icons/chess-icons'

import { BOTTOM_NAV_ITEMS } from '../navigation'
import { screenPath } from '../screens'

import { useCommandPalette } from './use-command-palette'

import type { ShellScreen } from '../screens'

export interface BottomNavProps {
  screen: ShellScreen
}

const tabClass =
  'flex h-[58px] min-w-11 flex-col items-center justify-center gap-[3px] text-[11px] text-faint outline-none focus-visible:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground'

/** The tab bar that replaces the sidebar below 1024px: four destinations and More, which
 *  opens the command palette (the app's full index). Rendered only there, so it never
 *  competes with the sidebar for the nav landmark. */
export function BottomNav({ screen }: BottomNavProps) {
  const palette = useCommandPalette()

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-frame pb-[env(safe-area-inset-bottom)]"
    >
      {BOTTOM_NAV_ITEMS.map((item) => (
        <Link
          key={item.id}
          to={screenPath(item.screen)}
          className={tabClass}
          {...(screen.nav === item.id ? { 'aria-current': 'page' as const } : {})}
        >
          <item.icon className="size-5" aria-hidden="true" />
          {item.label}
        </Link>
      ))}
      <button type="button" onClick={palette.open} className={tabClass}>
        <MoreIcon className="size-5" aria-hidden="true" />
        More
      </button>
    </nav>
  )
}
