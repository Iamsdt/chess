import 'fake-indexeddb/auto'

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { ThemeProvider } from '@/design'

import { routeTree } from '../routes'

/** jsdom lays nothing out, so the handful of layout APIs the shell's Radix and cmdk
 *  dependencies reach for have to be stubbed before anything renders. */
beforeAll(() => {
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {
      // Nothing is ever laid out in jsdom, so there is nothing to report.
    }
    unobserve(): void {
      // Nothing is ever laid out in jsdom, so there is nothing to report.
    }
    disconnect(): void {
      // Nothing is ever laid out in jsdom, so there is nothing to report.
    }
  }
  globalThis.ResizeObserver = ResizeObserverStub
  Element.prototype.scrollIntoView = function scrollIntoView(): void {
    // No viewport in jsdom.
  }
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {
    // The router restores scroll on navigation; jsdom has nothing to scroll.
  })
})

/** The shell reads `innerWidth` directly, exactly as the prototype's shell.js does. */
function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  window.dispatchEvent(new Event('resize'))
}

async function renderShell(path: string, width: number) {
  setViewport(width)
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  const user = userEvent.setup()
  const { container } = render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
  await waitFor(
    () => {
      expect(router.state.status).toBe('idle')
    },
    { timeout: 5000 },
  )
  return { router, user, container }
}

const chatPanel = () => screen.queryByRole('complementary', { name: 'Chat with Sage' })
const askSage = () => screen.queryByRole('button', { name: 'Ask Sage' })

beforeEach(() => {
  localStorage.clear()
})

/** The top bar. Not `banner`: testing-library maps every `<header>`, Today's included. */
const topBar = () => document.querySelector<HTMLElement>('[data-slot="top-bar"]')!
const sidebar = () => screen.queryByRole('complementary', { name: 'Sidebar' })
const navToggle = () => screen.queryByRole('button', { name: /^(Collapse|Expand) sidebar$/ })

describe('AppShell layout', () => {
  it('docks the sidebar and the Sage panel at 1440', async () => {
    await renderShell('/', 1440)

    expect(sidebar()).toBeVisible()
    expect(chatPanel()).toBeVisible()
    expect(screen.getByRole('main')).toBeVisible()
  })

  it('no longer renders the chess garden widget or a floating Ask Sage button', async () => {
    await renderShell('/', 1440)

    expect(screen.queryByText('Your chess garden')).not.toBeInTheDocument()
    // The only Ask Sage control is the one in the top bar.
    const buttons = screen.getAllByRole('button', { name: 'Ask Sage' })
    expect(buttons).toHaveLength(1)
    expect(buttons[0]?.closest('[data-slot="top-bar"]')).not.toBeNull()
  })

  it('puts Search with its shortcut, Ask Sage and the theme toggle in the top bar', async () => {
    await renderShell('/', 1440)

    const bar = topBar()
    expect(within(bar).getByRole('button', { name: 'Search' })).toBeVisible()
    expect(within(bar).getByText('Ctrl')).toBeVisible()
    expect(within(bar).getByRole('button', { name: 'Ask Sage' })).toBeVisible()
    expect(within(bar).getByRole('button', { name: /^Switch to (light|dark) mode$/ })).toBeVisible()
  })

  it('shows the screen under its nav group as a breadcrumb', async () => {
    await renderShell('/play/game', 1440)

    const bar = topBar()
    expect(within(bar).getByText('Play')).toBeVisible()
    expect(within(bar).getByText('Sparring')).toBeVisible()
  })

  it('opens the command palette from the top-bar Search button', async () => {
    const { user } = await renderShell('/', 1440)

    await user.click(within(topBar()).getByRole('button', { name: 'Search' }))

    expect(await screen.findByRole('dialog', { name: 'Command palette' })).toBeVisible()
  })

  it('keeps the Today header free of its own search and theme controls', async () => {
    await renderShell('/', 1440)

    // The top bar owns them, so exactly one of each exists in the whole page.
    expect(screen.getAllByRole('button', { name: 'Search' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /^Switch to (light|dark) mode$/ })).toHaveLength(1)
  })

  it('swaps the sidebar for the tab bar at 390 and does not turn phones away', async () => {
    await renderShell('/', 390)

    expect(sidebar()).not.toBeInTheDocument()
    expect(navToggle()).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toBeVisible()
    const bar = screen.getByRole('navigation', { name: 'Main navigation' })
    for (const name of ['Today', 'Play', 'Puzzles', 'Analysis']) {
      expect(within(bar).getByRole('link', { name })).toBeVisible()
    }
    expect(within(bar).getByRole('button', { name: 'More' })).toBeVisible()
  })

  it('shows the tab bar up to 1023 and the sidebar from 1024', async () => {
    await renderShell('/', 1023)
    expect(sidebar()).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  })

  it('shows the sidebar and no tab bar at 1024', async () => {
    await renderShell('/', 1024)

    expect(sidebar()).toBeVisible()
    expect(within(sidebar()!).getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
    expect(screen.getAllByRole('navigation', { name: 'Main navigation' })).toHaveLength(1)
  })

  it('marks the current tab and opens the palette from More', async () => {
    const { user } = await renderShell('/puzzles', 390)

    const bar = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(bar).getByRole('link', { name: 'Puzzles' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await user.click(within(bar).getByRole('button', { name: 'More' }))
    expect(await screen.findByRole('dialog', { name: 'Command palette' })).toBeVisible()
  })

  it('follows the viewport when it changes under the user', async () => {
    await renderShell('/', 1440)
    expect(sidebar()).toBeVisible()

    act(() => {
      setViewport(800)
    })
    await waitFor(() => {
      expect(sidebar()).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'More' })).toBeVisible()
  })
})

describe('sidebar mini rail', () => {
  it('is the full sidebar by default on a page screen', async () => {
    await renderShell('/', 1440)

    expect(navToggle()).toHaveAccessibleName('Collapse sidebar')
    expect(within(sidebar()!).getByText('Chess King')).toBeVisible()
    expect(within(sidebar()!).getByText('Library')).toBeVisible()
  })

  it('folds to icons from the top-bar toggle and remembers the choice', async () => {
    const { user } = await renderShell('/', 1440)

    await user.click(navToggle()!)

    expect(navToggle()).toHaveAccessibleName('Expand sidebar')
    expect(within(sidebar()!).queryByText('Chess King')).not.toBeInTheDocument()
    expect(within(sidebar()!).queryByText('Library')).not.toBeInTheDocument()
    // Icons keep their names for screen readers.
    expect(within(sidebar()!).getByRole('link', { name: 'Puzzles' })).toBeVisible()
    expect(localStorage.getItem('ck-nav')).toBe('mini')

    await user.click(navToggle()!)
    expect(navToggle()).toHaveAccessibleName('Collapse sidebar')
    expect(localStorage.getItem('ck-nav')).toBe('full')
  })

  it('starts as the rail on a later visit when the user saved it', async () => {
    localStorage.setItem('ck-nav', 'mini')
    await renderShell('/puzzles', 1440)

    expect(navToggle()).toHaveAccessibleName('Expand sidebar')
  })

  it('is the rail by default on a board screen, whatever was saved', async () => {
    localStorage.setItem('ck-nav', 'full')
    await renderShell('/analysis', 1440)

    expect(navToggle()).toHaveAccessibleName('Expand sidebar')
    expect(within(sidebar()!).queryByText('Library')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analysis' })).toHaveAttribute('aria-current', 'page')
  })

  it('lets the user expand it on a board screen without overwriting the saved choice', async () => {
    const { user } = await renderShell('/analysis', 1440)

    await user.click(navToggle()!)

    expect(navToggle()).toHaveAccessibleName('Collapse sidebar')
    expect(within(sidebar()!).getByText('Library')).toBeVisible()
    expect(localStorage.getItem('ck-nav')).toBeNull()
  })

  it('goes back to the rail when the user leaves a board page and returns', async () => {
    const { user, router } = await renderShell('/analysis', 1440)
    await user.click(navToggle()!)

    await act(async () => {
      await router.navigate({ to: '/openings' })
    })
    await act(async () => {
      await router.navigate({ to: '/analysis' })
    })

    await waitFor(() => {
      expect(navToggle()).toHaveAccessibleName('Expand sidebar')
    })
  })
})

describe('Sage panel behaviour', () => {
  it('starts closed below 1280 and opens over the page from the top-bar button', async () => {
    const { user } = await renderShell('/', 1024)

    expect(chatPanel()).not.toBeInTheDocument()
    const button = askSage()
    expect(button).toBeVisible()
    expect(button).toHaveAttribute('aria-expanded', 'false')

    await user.click(button!)
    expect(chatPanel()).toBeVisible()
    expect(askSage()).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => {
      expect(chatPanel()).toHaveFocus()
    })
  })

  it('toggles the docked panel from the top-bar button at 1440', async () => {
    const { user } = await renderShell('/', 1440)
    expect(chatPanel()).toBeVisible()

    await user.click(askSage()!)
    expect(chatPanel()).not.toBeInTheDocument()

    await user.click(askSage()!)
    expect(chatPanel()).toBeVisible()
  })

  it('closes the overlay on Escape and hands focus back to the Ask Sage button', async () => {
    const { user } = await renderShell('/', 1024)
    await user.click(askSage()!)
    expect(chatPanel()).toBeVisible()

    await user.keyboard('{Escape}')

    expect(chatPanel()).not.toBeInTheDocument()
    await waitFor(() => {
      expect(askSage()).toHaveFocus()
    })
  })

  it('opens Sage from the icon-only button on a phone', async () => {
    const { user } = await renderShell('/', 390)

    await user.click(askSage()!)

    expect(chatPanel()).toBeVisible()
  })

  it('obeys a screen that asks to start closed even on a wide viewport', async () => {
    await renderShell('/friends/live', 1600)
    expect(chatPanel()).not.toBeInTheDocument()
    expect(askSage()).toBeVisible()
  })

  it('remembers the panel preference only from docked widths', async () => {
    const { user } = await renderShell('/', 1440)
    await user.click(await screen.findByRole('button', { name: 'Close coach' }))

    expect(chatPanel()).not.toBeInTheDocument()
    expect(localStorage.getItem('ck-chat')).toBe('closed')
  })

  it('opens on the screen’s own intro and Try asking questions', async () => {
    await renderShell('/puzzles/solve', 1600)

    expect(await screen.findByText(/I can nudge you toward the idea/)).toBeVisible()
    expect(screen.getByText('Try asking')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Which pattern is this?' })).toBeVisible()
  })

  it('says Sage is paused where the prototype pauses the panel', async () => {
    const { user } = await renderShell('/friends/live', 1600)
    await user.click(screen.getByRole('button', { name: 'Ask Sage' }))

    expect(await screen.findByText(/I’m paused during live games, for fair play/)).toBeVisible()
  })

  it('asks the question when a quick reply is chosen', async () => {
    const { user } = await renderShell('/', 1440)

    await user.click(screen.getByRole('button', { name: 'Plan my week' }))

    // S09's panel sends a quick reply rather than loading it into the composer, so the
    // question lands in the thread and the composer stays empty for the next one.
    const thread = document.querySelector('[data-slot="coach-thread"]')
    expect(thread).not.toBeNull()
    await waitFor(() => {
      expect(thread?.textContent).toContain('Plan my week')
    })
    expect(screen.getByLabelText('Message Sage')).toHaveValue('')
  })
})

describe('keyboard layer', () => {
  it('opens the panel and focuses the composer on "/"', async () => {
    const { user } = await renderShell('/', 1024)
    expect(chatPanel()).not.toBeInTheDocument()

    await user.keyboard('/')

    expect(chatPanel()).toBeVisible()
    await waitFor(() => {
      expect(screen.getByLabelText('Message Sage')).toHaveFocus()
    })
  })

  it('leaves "/" alone while the user is writing', async () => {
    const { user } = await renderShell('/', 1440)
    const composer = screen.getByLabelText('Message Sage')

    await user.click(composer)
    await user.keyboard('1/2')

    expect(composer).toHaveValue('1/2')
  })

  it('navigates on the "g" chord', async () => {
    const { user, router } = await renderShell('/', 1440)

    await user.keyboard('gz')

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/puzzles')
    })
  })

  it('forgets a "g" that is not followed by a destination', async () => {
    const { user, router } = await renderShell('/', 1440)

    await user.keyboard('gq')
    await user.keyboard('z')

    expect(router.state.location.pathname).toBe('/')
  })

  it('opens the command palette on ⌘K and navigates from it', async () => {
    const { user, router } = await renderShell('/', 1440)

    await user.keyboard('{Meta>}k{/Meta}')
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' })
    await user.click(within(dialog).getByText('Openings'))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/openings')
    })
  })
})

describe('accessibility', () => {
  it('has no axe violations with the panel docked', async () => {
    const { container } = await renderShell('/', 1440)
    // color-contrast needs real pixels to sample; jsdom has none, so it is checked by
    // eye against the prototype rather than asserted here.
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations.map((violation) => violation.id)).toEqual([])
  }, 30_000)

  it('has no axe violations on the mobile frame', async () => {
    const { container } = await renderShell('/puzzles', 390)
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations.map((violation) => violation.id)).toEqual([])
  }, 30_000)
})
