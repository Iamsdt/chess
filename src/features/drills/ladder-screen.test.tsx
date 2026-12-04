import 'fake-indexeddb/auto'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { kvRepo } from '@/data'
import { ThemeProvider } from '@/design'

import { buildLadderLine } from './ladder-line'
import {
  createLadderRecordsPort,
  LADDER_RECORDS_KEY,
  LadderRecordsContext,
  type LadderRecordsPort,
} from './ladder-records'
import { LADDER_RUNGS } from './ladder-rungs'
import { LadderScreen } from './ladder-screen'
import { installBoardShims } from './test-support'

beforeAll(() => {
  installBoardShims()
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {
      // No layout in jsdom.
    }
    unobserve(): void {
      // No layout in jsdom.
    }
    disconnect(): void {
      // No layout in jsdom.
    }
  }
  globalThis.ResizeObserver = ResizeObserverStub
  Element.prototype.scrollIntoView = function scrollIntoView(): void {
    // No viewport in jsdom.
  }
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})

beforeEach(async () => {
  await kvRepo.clear()
})

function renderLadder(
  entry = '/drills/calc',
  port: LadderRecordsPort = createLadderRecordsPort(kvRepo),
) {
  const rootRoute = createRootRoute()
  const calc = createRoute({
    getParentRoute: () => rootRoute,
    path: '/drills/calc',
    component: LadderScreen,
    validateSearch: (search: Record<string, unknown>): { rung?: string } =>
      typeof search.rung === 'string' ? { rung: search.rung } : {},
  })
  const puzzles = createRoute({
    getParentRoute: () => rootRoute,
    path: '/puzzles',
    component: () => <div>Puzzles</div>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([calc, puzzles]),
    history: createMemoryHistory({ initialEntries: [entry] }),
  })
  return render(
    <ThemeProvider>
      <LadderRecordsContext value={port}>
        <RouterProvider router={router} />
      </LadderRecordsContext>
    </ThemeProvider>,
  )
}

describe('ladder content', () => {
  it.each(LADDER_RUNGS.map((rung) => [rung.id, rung] as const))(
    'rung %s replays legally and ends on its target',
    (_id, rung) => {
      const line = buildLadderLine(rung)
      expect(line).not.toBeNull()
      expect(line?.steps).toHaveLength(rung.line.length + 1)
      expect(line?.steps.at(-1)?.san).toBe(rung.target)
      expect(rung.line.length).toBe(rung.depth)
    },
  )
})

describe('LadderScreen', () => {
  it('shows an honest empty overview: nothing climbed, only the first rung open', async () => {
    renderLadder()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Calculation ladder' }),
    ).toBeVisible()
    expect(screen.getByText('0/7')).toBeVisible()
    expect(screen.getAllByText('Locked')).toHaveLength(LADDER_RUNGS.length - 1)
    expect(screen.getByRole('link', { name: /Two moves, then strike/ })).toBeVisible()
  })

  it('hides the answer until asked, then records the learner’s own answer', async () => {
    const user = userEvent.setup()
    renderLadder('/drills/calc?rung=c1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Two moves, then strike' }),
    ).toBeVisible()
    expect(screen.queryByText('Qb8+')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show the next move' }))
    expect(screen.getAllByText(/Qb8\+/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Previous move' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Yes, I saw it' }))
    expect(await screen.findByRole('link', { name: 'Next rung' })).toBeVisible()

    const stored = await kvRepo.get(LADDER_RECORDS_KEY)
    expect(stored?.c1?.attempts).toBe(1)
    expect(stored?.c1?.climbedAt).not.toBeNull()
  })

  it('"Not yet" counts an attempt but does not climb', async () => {
    const user = userEvent.setup()
    renderLadder('/drills/calc?rung=c1')
    await user.click(await screen.findByRole('button', { name: 'Show the next move' }))
    await user.click(screen.getByRole('button', { name: 'Not yet' }))
    await screen.findByRole('button', { name: 'Replay' })
    const stored = await kvRepo.get(LADDER_RECORDS_KEY)
    expect(stored?.c1).toEqual({ attempts: 1, climbedAt: null })
  })

  it('reads progress back from the database and unlocks the next rung', async () => {
    await createLadderRecordsPort(kvRepo).record('c1', true)
    renderLadder()
    expect(await screen.findByText('1/7')).toBeVisible()
    expect(screen.getAllByText('Climbed')).not.toHaveLength(0)
    await waitFor(() => {
      expect(screen.getAllByText('Locked')).toHaveLength(LADDER_RUNGS.length - 2)
    })
  })

  it('does not open a locked rung from the address bar', async () => {
    renderLadder('/drills/calc?rung=c5')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Calculation ladder' }),
    ).toBeVisible()
  })

  it('has no accessibility violations', async () => {
    const { container } = renderLadder('/drills/calc?rung=c1')
    await screen.findByRole('button', { name: 'Show the next move' })
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  })
})
