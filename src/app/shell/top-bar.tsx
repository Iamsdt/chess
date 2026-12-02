import { PanelLeft, Search } from 'lucide-react'

import { SimpleTooltip, ThemeToggle } from '@/design'
import { KnightIcon } from '@/design/icons/chess-icons'

import { NAV_ITEMS } from '../navigation'

import { useChatPanel } from './use-chat-panel'
import { useCommandPalette } from './use-command-palette'

import type { ShellScreen } from '../screens'
import type { Ref } from 'react'

export interface TopBarProps {
  screen: ShellScreen
  /** Below 1024px there is no sidebar to fold, and Search shrinks to an icon. */
  isMobile: boolean
  isMini: boolean
  onToggleNav: () => void
  /** The shell returns focus here when the overlay Sage closes. */
  askRef: Ref<HTMLButtonElement>
}

/** Where the screen sits: its sidebar group, then its own title when that adds something
 *  ("Play / Sparring"). Built from the registry, so no screen supplies crumbs of its own. */
function crumbsFor(screen: ShellScreen): { top: string; current: string | null } {
  const entry = NAV_ITEMS.find((item) => item.id === screen.nav)
  if (!entry) return { top: screen.title, current: null }
  return { top: entry.label, current: entry.label === screen.title ? null : screen.title }
}

const toolClass =
  'inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'

/** The 56px bar inside the frame: nav toggle, breadcrumb, then Search, Ask Sage and the
 *  theme toggle on the right. These three are the only copies in the app. */
export function TopBar({ screen, isMobile, isMini, onToggleNav, askRef }: TopBarProps) {
  const chat = useChatPanel()
  const palette = useCommandPalette()
  const crumbs = crumbsFor(screen)
  const navLabel = isMini ? 'Expand sidebar' : 'Collapse sidebar'

  return (
    <header
      data-slot="top-bar"
      className="relative z-10 flex h-14 flex-none items-center gap-3 border-b bg-frame/90 pr-2.5 pl-4 backdrop-blur-md max-lg:sticky max-lg:top-0 lg:pr-4 lg:pl-5"
    >
      {isMobile ? null : (
        <SimpleTooltip content={navLabel} side="bottom">
          <button
            type="button"
            onClick={onToggleNav}
            aria-label={navLabel}
            aria-expanded={!isMini}
            className={toolClass}
          >
            <PanelLeft className="size-[18px]" aria-hidden="true" />
          </button>
        </SimpleTooltip>
      )}

      <div className="flex min-w-0 items-center gap-2 font-medium">
        <span className="truncate">{crumbs.top}</span>
        {crumbs.current === null ? null : (
          <>
            <span className="text-faint max-md:hidden" aria-hidden="true">
              /
            </span>
            <span className="truncate text-muted-foreground max-md:hidden">{crumbs.current}</span>
          </>
        )}
      </div>

      <div className="flex-1" />

      <button
        type="button"
        onClick={palette.open}
        aria-label="Search"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-[34px] items-center gap-2 rounded-lg border bg-card pr-1.5 pl-2.5 text-sm text-faint outline-none hover:border-input focus-visible:ring-[3px] focus-visible:ring-ring/50 max-lg:w-9 max-lg:justify-center max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:text-muted-foreground max-lg:hover:bg-secondary lg:w-[230px]"
      >
        <Search className="size-[15px] shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left max-lg:hidden">Search…</span>
        <span className="flex gap-1 max-lg:hidden" aria-hidden="true">
          <kbd className="kbd">Ctrl</kbd>
          <kbd className="kbd">K</kbd>
        </span>
      </button>

      <button
        ref={askRef}
        type="button"
        onClick={chat.toggle}
        disabled={!chat.isAvailable}
        aria-label="Ask Sage"
        aria-expanded={chat.isOpen}
        className="flex h-[34px] items-center gap-2 rounded-lg border bg-card px-2.5 text-sm font-medium outline-none hover:border-input hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 max-md:px-1.5"
      >
        <span className="grid size-6 place-items-center rounded-[7px] bg-primary text-primary-foreground">
          <KnightIcon className="size-4" aria-hidden="true" />
        </span>
        <span className="max-md:hidden">Ask Sage</span>
      </button>

      <ThemeToggle className="size-9 rounded-lg border-0 bg-transparent text-muted-foreground shadow-none hover:bg-secondary" />
    </header>
  )
}
