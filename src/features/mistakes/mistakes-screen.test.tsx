import 'fake-indexeddb/auto'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { kvRepo, mistakesRepo, srsCardsRepo } from '@/data'
import { ThemeProvider } from '@/design'
import { makeEngineLine, toTimestamp, toUci, type EngineScore } from '@/domain'
import { createEngine, type EngineEnvironment } from '@/engine'
import { createFakeEngineFleet, type FakeEngineFleet } from '@/engine/testing/fake-engine'
import { lineMistake, newCard } from '@/features/srs/fixtures'
import { thinkNotes } from '@/think'

import { MistakesScreen, type MistakesScreenProps } from './mistakes-screen'

beforeAll(() => {
  class ResizeObserverStub implements ResizeObserver {
    observe(): void {
      // Nothing is ever laid out in jsdom.
    }
    unobserve(): void {
      // See above.
    }
    disconnect(): void {
      // See above.
    }
  }
  globalThis.ResizeObserver = ResizeObserverStub
  Element.prototype.scrollIntoView = function scrollIntoView(): void {
    // No viewport in jsdom.
  }
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})

const axeOptions = { rules: { 'color-contrast': { enabled: false } } }

const DAY = 86_400_000

function renderMistakesScreen(props: MistakesScreenProps = {}) {
  const rootRoute = createRootRoute()
  const mistakesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/mistakes',
    component: () => <MistakesScreen {...props} />,
  })
  const routeTree = rootRoute.addChildren([mistakesRoute])
  const history = createMemoryHistory({ initialEntries: ['/mistakes'] })
  const router = createRouter({ routeTree, history })

  return render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
}

const ENVIRONMENT: EngineEnvironment = {
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  hasSharedArrayBuffer: true,
  crossOriginIsolated: true,
}
const cp = (value: number): EngineScore => ({ kind: 'cp', value })
// White's answer to ...Qe7 in the fixture position: Qxe5+, Qxe5.
const REFUTATION = [
  makeEngineLine({ multipv: 1, depth: 14, score: cp(300), pv: ['d5e5', 'e7e5'].map(toUci) }),
]

function fakeEngine() {
  const fleet = createFakeEngineFleet({ autoFinishOnStop: true })
  const engine = createEngine({ spawn: fleet.factory, environment: ENVIRONMENT, baseUrl: '/' })
  return { fleet, engine }
}

async function firstSearch(fleet: FakeEngineFleet) {
  await waitFor(() => {
    expect(fleet.clients[0]?.current).toBeTruthy()
  })
  const search = fleet.clients[0]?.current
  if (search == null) throw new Error('no search')
  return search
}

const click = (square: string) => {
  const target = document.querySelector(`[data-square="${square}"]`)
  if (target === null) throw new Error(`no square ${square}`)
  fireEvent.click(target)
}

/** One mistake with its card; `dueDays` is relative to now, negative for overdue. */
async function seed(
  id: string,
  dueDays: number,
  options: { state?: 'new' | 'review'; origin?: string } = {},
): Promise<void> {
  const { state = 'new', origin = `vs Stockfish ${id}` } = options
  await mistakesRepo.add(lineMistake(id, { originLabel: origin }))
  await srsCardsRepo.put(
    newCard(id, {
      state,
      reps: state === 'new' ? 0 : 3,
      stability: state === 'new' ? 0 : 6,
      lastReviewedAt: state === 'new' ? null : toTimestamp(Date.now() - 6 * DAY),
      due: toTimestamp(Date.now() + dueDays * DAY),
    }),
  )
}

beforeEach(async () => {
  await mistakesRepo.clear()
  await srsCardsRepo.clear()
  await kvRepo.clear()
  thinkNotes.clear()
})

describe('MistakesScreen', () => {
  it('shows a calm empty state before anything is banked', async () => {
    renderMistakesScreen()
    expect(await screen.findByText('No mistakes saved yet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Mistakes' })).toBeInTheDocument()
  })

  it('lists each mistake as a card: what you played, where from, what it cost', async () => {
    await seed('a', -1, { origin: 'vs Fork Bot' })
    renderMistakesScreen()
    expect(await screen.findByText('You played 21…Qe7')).toBeInTheDocument()
    expect(screen.getByText('vs Fork Bot')).toBeInTheDocument()
    expect(screen.getByText('MB-01')).toBeInTheDocument()
    expect(screen.getByText('Black to move')).toBeInTheDocument()
    expect(screen.getByText('Fix it →')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Due today' })).toHaveTextContent('1 due today')
  })

  it('pages the list with a real Show more', async () => {
    // One page is 12 cards; 14 leaves two behind the button.
    for (let i = 0; i < 14; i += 1) await seed(`m${String(i)}`, -1)
    renderMistakesScreen()
    const more = await screen.findByRole('button', { name: /Show more \(2 left\)/ })
    expect(screen.getAllByRole('article')).toHaveLength(12)
    fireEvent.click(more)
    expect(screen.getAllByRole('article')).toHaveLength(14)
  })

  it('"Not today" moves every due card to tomorrow', async () => {
    await seed('a', -1)
    renderMistakesScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Not today' }))
    await waitFor(async () => {
      expect(await srsCardsRepo.countDue({ kind: 'mistake' })).toBe(0)
    })
  })

  it('starts a review from the bar, shows the recap on a miss, and saves the result', async () => {
    await seed('a', -1)
    renderMistakesScreen()
    fireEvent.click(await screen.findByRole('button', { name: /Start review/ }))

    expect(await screen.findByTestId('review-session')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Need a hint?' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show me' }))
    expect(await screen.findByText('The idea you missed')).toBeInTheDocument()
    expect(screen.getByText('Qf3+', { selector: '.san' })).toBeInTheDocument()

    await waitFor(async () => {
      const card = await srsCardsRepo.get(newCard('a').id)
      expect(card?.state).toBe('learning')
      expect(card?.reps).toBe(1)
    })
  })

  it('plays a correct line through to the end of the session', async () => {
    await seed('a', -1)
    renderMistakesScreen()
    fireEvent.click(await screen.findByRole('button', { name: /Start review/ }))
    await screen.findByTestId('review-session')

    click('f6')
    click('f3')
    // The scripted reply (Kg1) arrives a beat later; then the finishing move.
    await waitFor(() => {
      expect(document.querySelector('[data-square="g1"]')).not.toBeNull()
    })
    await new Promise((resolve) => setTimeout(resolve, 600))
    click('f3')
    click('e2')

    expect(await screen.findByText("That's the idea")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /See how it went/ }))
    expect(await screen.findByTestId('review-done')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Mistakes' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mistakes' })).toBeInTheDocument()
  })

  it('passes accessibility audit', async () => {
    await seed('a', -1)
    const { container } = renderMistakesScreen()
    await screen.findByText('You played 21…Qe7')
    const results = await axe(container, axeOptions)
    expect(results.violations.map((violation) => violation.id)).toEqual([])
  })
})

describe('fixing a mistake', () => {
  it('rejects the played move, accepts the better one and schedules the card', async () => {
    await seed('a', 5, { state: 'review' })
    renderMistakesScreen()
    fireEvent.click(await screen.findByRole('button', { name: /You played/ }))
    expect(await screen.findByText(/Find a better move than Qe7/)).toBeInTheDocument()

    click('f6')
    click('e7')
    expect((await screen.findAllByText(/is the move from the game/)).length).toBeGreaterThan(0)

    click('f6')
    click('f3')
    expect(await screen.findByText('Fixed.')).toBeInTheDocument()
    await waitFor(async () => {
      const card = await srsCardsRepo.get(newCard('a').id)
      expect(card?.reps).toBe(4)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Back to Mistakes' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mistakes' })).toBeInTheDocument()
  })

  it('"Why is it bad?" plays the move, then steps the engine\'s reply line and tells Sage', async () => {
    await seed('a', 5, { state: 'review' })
    const { fleet, engine } = fakeEngine()
    renderMistakesScreen({ engine })
    fireEvent.click(await screen.findByRole('button', { name: /You played/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Why is Qe7 bad?' }))

    expect((await screen.findAllByText(/Asking the engine/)).length).toBeGreaterThan(0)
    const search = await firstSearch(fleet)
    // The engine is asked about the position after the learner's move, not before it.
    expect(search.request.fen).toContain('5r2/p3qrk1/')
    await act(async () => {
      search.finish({ depth: 14, lines: REFUTATION })
      await Promise.resolve()
    })

    // Step 1: your move is on the board.
    expect(await screen.findByText('Move 1/3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next move' }))
    expect(screen.getByText('Move 2/3')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('Move 3/3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next move' })).toBeDisabled()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('Move 2/3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Start of line' }))
    expect(screen.getByText('Before your move')).toBeInTheDocument()

    const [note] = thinkNotes.get()
    expect(note?.text).toBe(
      'After 21…Qe7, White replies 22.Qxe5+, taking a piece with check. The engine’s line: 22.Qxe5+ Qxe5. It rates 21…Qe7 +3.00, bad for Black.',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Find a better move' }))
    expect(thinkNotes.get()).toHaveLength(0)
    expect(screen.getByText(/Find a better move than Qe7/)).toBeInTheDocument()
    await engine.shutdown()
  })

  it("clears Sage's note when the screen is left mid-line", async () => {
    await seed('a', 5, { state: 'review' })
    const { fleet, engine } = fakeEngine()
    renderMistakesScreen({ engine })
    fireEvent.click(await screen.findByRole('button', { name: /You played/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Why is Qe7 bad?' }))
    const search = await firstSearch(fleet)
    await act(async () => {
      search.finish({ depth: 14, lines: REFUTATION })
      await Promise.resolve()
    })
    await screen.findByText('Move 1/3')
    expect(thinkNotes.get()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Back to Mistakes' }))
    expect(thinkNotes.get()).toHaveLength(0)
    await engine.shutdown()
  })

  it('says so plainly when the engine fails, and offers another go', async () => {
    await seed('a', 5, { state: 'review' })
    const { fleet, engine } = fakeEngine()
    renderMistakesScreen({ engine })
    fireEvent.click(await screen.findByRole('button', { name: /You played/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Why is Qe7 bad?' }))
    const search = await firstSearch(fleet)
    await act(async () => {
      search.finish({ lines: [], score: null, bestMove: null })
      await Promise.resolve()
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('The engine could not finish')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    await engine.shutdown()
  })

  it('"Think instead" opens Think on the position and Done comes back', async () => {
    await seed('a', 5, { state: 'review' })
    const { engine } = fakeEngine()
    renderMistakesScreen({ engine })
    fireEvent.click(await screen.findByRole('button', { name: /You played/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Think instead' }))
    expect(await screen.findByText('Add at least one candidate.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText(/Find a better move than Qe7/)).toBeInTheDocument()
    await engine.shutdown()
  })
})
