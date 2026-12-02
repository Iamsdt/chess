import { useNavigate } from '@tanstack/react-router'
import { useCallback, useRef, type ReactNode } from 'react'

import { cn } from '@/design'

import { screenPath, type ScreenId, type ShellScreen } from '../screens'

import { BottomNav } from './bottom-nav'
import { SHELL_SIZES } from './breakpoints'
import { ChatPanel } from './chat-panel'
import { CommandPalette } from './command-palette'
import { ShellProvider } from './shell-provider'
import { Sidebar } from './sidebar'
import { TopBar } from './top-bar'
import { useChatPanel } from './use-chat-panel'
import { useCommandPalette } from './use-command-palette'
import { useShellShortcuts } from './use-shell-shortcuts'
import { useSidebarMini } from './use-sidebar-mini'
import { useShellViewport, type ShellViewport } from './use-viewport'

export interface AppShellProps {
  /** Which screen is on show: decides the current nav entry, the rail and Sage's context. */
  screen: ShellScreen
  children: ReactNode
  /** S09's Sage thread and composer. Left out, the shell renders its own placeholder. */
  chat?: ReactNode
}

/** The frame every screen lives in: sidebar (or tab bar), the framed page under its top
 *  bar, and the Sage panel. Takes its screen as a prop rather than reading the router, so
 *  the 404 and the error page get the same frame as a matched route. */
export function AppShell({ screen, children, chat }: AppShellProps) {
  const viewport = useShellViewport()

  return (
    <ShellProvider screen={screen} viewport={viewport}>
      <ShellFrame screen={screen} viewport={viewport} chat={chat}>
        {children}
      </ShellFrame>
    </ShellProvider>
  )
}

interface ShellFrameProps extends AppShellProps {
  viewport: ShellViewport
}

function ShellFrame({ screen, viewport, chat, children }: ShellFrameProps) {
  const panel = useChatPanel()
  const palette = useCommandPalette()
  const navigate = useNavigate()
  const askRef = useRef<HTMLButtonElement>(null)
  const nav = useSidebarMini(screen.id, screen.layout)

  const isDocked = panel.isOpen && !viewport.isOverlayChat
  const isOverlayOpen = panel.isOpen && viewport.isOverlayChat

  const closeChat = useCallback(() => {
    panel.close()
    // The top-bar button is what opened the overlay, so focus goes back to it.
    window.requestAnimationFrame(() => askRef.current?.focus())
  }, [panel])

  useShellShortcuts({
    onFocusChat: panel.focusComposer,
    onEscape: () => {
      if (!palette.isOpen && isOverlayOpen) closeChat()
    },
    onTogglePalette: palette.toggle,
    onNavigate: (id: ScreenId) => {
      void navigate({ to: screenPath(id) })
    },
  })

  const navWidth = nav.isMini ? SHELL_SIZES.sidebarMini : SHELL_SIZES.sidebar
  const gridTemplateColumns = viewport.isMobile
    ? 'minmax(0,1fr)'
    : `${String(navWidth)}px minmax(0,1fr)${isDocked ? ` ${String(SHELL_SIZES.chatPanel)}px` : ''}`

  return (
    <>
      <div
        className={cn(
          'grid',
          viewport.isMobile ? 'min-h-dvh' : 'h-dvh grid-rows-[minmax(0,1fr)] overflow-hidden',
        )}
        style={{ gridTemplateColumns }}
      >
        {viewport.isMobile ? null : <Sidebar screen={screen} mini={nav.isMini} />}

        <div
          className={cn(
            'ck-checker flex min-h-0 min-w-0 flex-col bg-frame',
            viewport.isMobile
              ? 'min-h-dvh'
              : cn('my-2 overflow-hidden rounded-xl border', isDocked ? 'mr-0' : 'mr-2'),
          )}
        >
          <TopBar
            screen={screen}
            isMobile={viewport.isMobile}
            isMini={nav.isMini}
            onToggleNav={nav.toggle}
            askRef={askRef}
          />
          <main
            id="main"
            tabIndex={-1}
            className={cn(
              'relative min-w-0 flex-1 outline-none',
              viewport.isMobile
                ? 'pb-[calc(84px+env(safe-area-inset-bottom))]'
                : 'min-h-0 overflow-auto',
            )}
          >
            {children}
          </main>
        </div>

        {isDocked ? (
          <ChatPanel overlay={false} onClose={closeChat}>
            {chat}
          </ChatPanel>
        ) : null}
      </div>

      {isOverlayOpen ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={closeChat}
            className="fixed inset-0 z-55 bg-black/35"
          />
          <ChatPanel overlay onClose={closeChat}>
            {chat}
          </ChatPanel>
        </>
      ) : null}

      {viewport.isMobile ? <BottomNav screen={screen} /> : null}
      <CommandPalette />
    </>
  )
}
