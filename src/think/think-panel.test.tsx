import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { makeEngineLine, toFen, toSquare, toUci, type EngineScore } from '@/domain'
import { createEngine, type Engine, type EngineEnvironment } from '@/engine'
import { createFakeEngineFleet, type FakeEngineFleet } from '@/engine/testing/fake-engine'

import { thinkNotes } from './notes'
import { ThinkBar, ThinkPanel } from './think-panel'
import { useThink, type Think } from './use-think'

const ENVIRONMENT: EngineEnvironment = {
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  hasSharedArrayBuffer: true,
  crossOriginIsolated: true,
}
const ITALIAN = toFen('r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4')
const cp = (value: number): EngineScore => ({ kind: 'cp', value })
const LINES = [
  makeEngineLine({ multipv: 1, depth: 14, score: cp(130), pv: ['f3d4', 'e5d4'].map(toUci) }),
  makeEngineLine({ multipv: 2, depth: 14, score: cp(60), pv: ['e1g1', 'd4f3'].map(toUci) }),
  makeEngineLine({ multipv: 3, depth: 14, score: cp(-80), pv: ['f3e5', 'd8g5'].map(toUci) }),
]

/** The latest hook value, read by the test to drive the board as a drag would. */
const handle: { current: Think | null } = { current: null }
function Harness({ engine, onExit }: { readonly engine: Engine; readonly onExit: () => void }) {
  const think = useThink(ITALIAN, { engine, onExit })
  useEffect(() => {
    handle.current = think
  })
  return (
    <>
      <ThinkBar think={think} />
      <ThinkPanel think={think} />
    </>
  )
}

function setUp() {
  const fleet = createFakeEngineFleet({ autoFinishOnStop: true })
  const engine = createEngine({ spawn: fleet.factory, environment: ENVIRONMENT, baseUrl: '/' })
  const onExit = vi.fn()
  const view = render(<Harness engine={engine} onExit={onExit} />)
  return { fleet, engine, onExit, view }
}

const play = (from: string, to: string) => {
  act(() => {
    handle.current?.board.onMove({ from: toSquare(from), to: toSquare(to) })
  })
}

async function firstSearch(fleet: FakeEngineFleet) {
  await waitFor(() => {
    expect(fleet.clients[0]?.current).toBeTruthy()
  })
  const search = fleet.clients[0]?.current
  if (search == null) throw new Error('no search')
  return search
}

describe('Think panel', () => {
  it('runs pick, guess, check and reveal against the engine', async () => {
    const user = userEvent.setup()
    const { fleet, engine } = setUp()

    expect(screen.getByText('Add at least one candidate.')).toBeInTheDocument()
    play('e1', 'g1')
    play('f3', 'e5')
    expect(handle.current?.board.shapes.arrows.map((a) => [a.label, a.kind])).toEqual([
      ['A', 'cand-a'],
      ['B', 'cand-b'],
    ])
    // Nothing is played: the board still shows the Think position.
    expect(handle.current?.board.fen).toBe(ITALIAN)

    const check = screen.getByRole('button', { name: 'Check with engine' })
    expect(check).toHaveAttribute('aria-disabled', 'true')
    // Pressed before every line has a guess: no search, and the panel says what is missing.
    await user.click(check)
    expect(fleet.clients[0]?.current ?? null).toBeNull()
    expect(screen.getByText('Pick Good, Equal or Bad on each line first.')).toBeInTheDocument()
    const [first, second] = screen.getAllByRole('group')
    if (first === undefined || second === undefined) throw new Error('no guess controls')
    await user.click(within(first).getByRole('button', { name: 'Good' }))
    expect(check).toHaveAttribute('aria-disabled', 'true')
    await user.click(within(second).getByRole('button', { name: 'Good' }))
    expect(check).toHaveAttribute('aria-disabled', 'false')

    await user.click(check)
    const search = await firstSearch(fleet)
    expect(search.request.multiPv).toBeGreaterThan(20)
    await act(async () => {
      search.emit({ depth: 8, lines: LINES.map((l) => ({ ...l, depth: 8 })) })
      await Promise.resolve()
    })
    expect(await screen.findByText('Checking… depth 8/14')).toBeInTheDocument()
    await act(async () => {
      search.finish({ depth: 14, lines: LINES })
      await Promise.resolve()
    })

    expect(await screen.findByText('Guesses right')).toBeInTheDocument()
    expect(screen.getByText('0/2')).toBeInTheDocument()
    expect(screen.getByText(/^2nd of \d+ moves$/)).toBeInTheDocument()
    expect(screen.getByText('✗ Equal, you said good')).toBeInTheDocument()
    expect(screen.getByText('✗ Bad, you said good')).toBeInTheDocument()

    // The engine's first choice was missed: offered as C, and drawn dashed at the start.
    expect(
      handle.current?.board.shapes.arrows.some((a) => a.kind === 'engine' && a.dashed === true),
    ).toBe(true)
    const notes = thinkNotes.get()
    expect(notes.map((n) => [n.letter, n.san])).toEqual([
      ['A', 'O-O'],
      ['B', 'Nxe5'],
    ])
    expect(notes[0]?.text).toBe(
      'Best reply is 4…Nxf3+. The engine rates this +0.60, equal for White.',
    )

    await user.click(screen.getByRole('button', { name: /Compare as C/ }))
    expect(thinkNotes.get()).toHaveLength(3)
    expect(screen.getByText('Line after Nxd4')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next move' }))
    expect(handle.current?.board.fen).not.toBe(ITALIAN)
    expect(screen.getByText('1/2')).toBeInTheDocument()
    await engine.shutdown()
  })

  it('Done leaves Think, stops a running check and clears Sage’s notes', async () => {
    const user = userEvent.setup()
    const { fleet, engine, onExit, view } = setUp()
    play('f3', 'd4')
    await user.click(screen.getByRole('button', { name: 'Good' }))
    await user.click(screen.getByRole('button', { name: 'Check with engine' }))
    const search = await firstSearch(fleet)

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(onExit).toHaveBeenCalledOnce()
    await waitFor(() => {
      expect(search.stopped).toBe(true)
    })
    expect(thinkNotes.get()).toHaveLength(0)
    view.unmount()
    await engine.shutdown()
  })

  it('says so in plain words when the engine fails', async () => {
    const user = userEvent.setup()
    const { fleet, engine } = setUp()
    play('f3', 'd4')
    await user.click(screen.getByRole('button', { name: 'Good' }))
    await user.click(screen.getByRole('button', { name: 'Check with engine' }))
    const search = await firstSearch(fleet)
    await act(async () => {
      search.finish({ lines: [], score: null, bestMove: null })
      await Promise.resolve()
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The engine could not finish this check. Try again.',
    )
    // Still in pick, and the button is there to try again.
    expect(screen.getByRole('button', { name: 'Check with engine' })).toBeEnabled()
    await engine.shutdown()
  })
})
