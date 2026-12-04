import { ArrowLeft, Eye, Lightbulb, SkipForward, TriangleAlert } from 'lucide-react'
import { useCallback, useState } from 'react'

import { Board } from '@/board'
import { usePublishCoachContext } from '@/coach/context/screen-context'
import { Button, cn, EmptyState, useTheme } from '@/design'
import { START_FEN } from '@/domain'
import type { Engine } from '@/engine'
import { ThinkBar, ThinkPanel, thinkSageCopy, useThink } from '@/think'

import { HintLadder } from '../components/hint-ladder'
import { ProgressDots } from '../components/progress-dots'
import { PuzzleAttribution } from '../components/puzzle-attribution'
import { SolverBoard } from '../components/solver-board'
import { SolverFeedback } from '../components/solver-feedback'
import { usePuzzleSession } from '../use-puzzle-session'

import { formatDuration } from './format'

import type { NavigateTo } from './navigation'
import type { PuzzleSessionKind } from '../session'
import type { ReactNode } from 'react'

/**
 * The solver, ported from `viewDrill` in `prototype/redesign.html`.
 *
 * One puzzle at a time on a board with no arrows on it, with the rating and the theme
 * hidden until the move has been played: showing them first would narrow the search
 * before the user has looked. When the puzzle is over they appear together with the
 * Lichess link the puzzles are attributed to, and Think opens on the position the puzzle
 * started from, so the moves that were not played can be compared one by one.
 */

/** A set started on the hub is picked up here, whichever of these kinds it was. */
const SOLVER_KINDS: readonly PuzzleSessionKind[] = [
  'adaptive-puzzles',
  'theme-puzzles',
  'daily-puzzle',
]

export interface PuzzleSolverProps {
  readonly navigate: NavigateTo
  /** Injected by tests so Think can run against a fake engine with no worker. */
  readonly engine?: Engine | undefined
}

export function PuzzleSolver({ navigate, engine }: PuzzleSolverProps) {
  const runner = usePuzzleSession({ kind: 'adaptive-puzzles', resumeKinds: SOLVER_KINDS })
  const { pieceSet } = useTheme()
  const [revealed, setRevealed] = useState(false)
  const [thinking, setThinking] = useState(false)

  const puzzle = runner.puzzle
  const solve = runner.solve
  const settled = runner.awaitingNext
  const showMeta = revealed || settled

  const exitThink = useCallback(() => {
    setThinking(false)
  }, [])
  // Think works on the position the puzzle started from, not the one it ended on: the
  // question is what else could have been played there.
  const think = useThink(puzzle?.fen ?? START_FEN, { engine, onExit: exitThink })
  const { restart: restartThink } = think
  const startThink = useCallback(() => {
    restartThink()
    setThinking(true)
  }, [restartThink])

  const color = solve?.userColor ?? 'white'
  // What Sage sees. While the puzzle is live it is told one is on the board and is given
  // neither the theme nor the rating (unless the solver is showing them), so it cannot
  // spoil the answer. Once the puzzle is over there is nothing left to protect.
  usePublishCoachContext(
    puzzle === null || solve === null
      ? null
      : thinking
        ? {
            position: { fen: puzzle.fen, orientation: color },
            look: 'Think · the moves you did not play',
            panel: { ctx: 'Think', ...thinkSageCopy(color) },
          }
        : {
            position: { fen: solve.game.fen, orientation: color },
            look: settled ? 'Puzzle · finished' : 'Puzzle · in progress',
            ...(settled
              ? {}
              : {
                  activePuzzle: {
                    id: puzzle.id,
                    ...(showMeta ? { theme: puzzle.theme, rating: puzzle.rating } : {}),
                  },
                }),
          },
  )

  if (runner.status === 'loading') {
    return (
      <Frame navigate={navigate}>
        <p className="text-sm text-muted-foreground" role="status">
          Choosing puzzles at your level…
        </p>
      </Frame>
    )
  }

  if (runner.status === 'error') {
    return (
      <Frame navigate={navigate}>
        <EmptyState
          icon={TriangleAlert}
          title="That set would not open"
          description={runner.error ?? 'Something went wrong reading this device’s storage.'}
          action={
            <Button
              onClick={() => {
                navigate('/puzzles')
              }}
            >
              Back to Puzzles
            </Button>
          }
        />
      </Frame>
    )
  }

  if (runner.status === 'empty') {
    return (
      <Frame navigate={navigate}>
        <EmptyState
          icon={TriangleAlert}
          title="No puzzles to draw from yet"
          description="The Lichess puzzle set has not been imported on this device. The Puzzles hub can bring it in."
          action={
            <Button
              className="btn btn-default"
              onClick={() => {
                navigate('/puzzles')
              }}
            >
              Go to Puzzles
            </Button>
          }
        />
      </Frame>
    )
  }

  if (runner.status === 'finished') {
    const summary = runner.summary
    return (
      <Frame navigate={navigate}>
        <EmptyState
          icon={Eye}
          title="That's the set"
          description={
            summary === null
              ? 'Nicely done.'
              : `${String(summary.solved)} of ${String(summary.attempted)} solved, ${formatDuration(summary.durationMs)} at the board.`
          }
          action={
            <Button
              className="btn btn-default"
              onClick={() => {
                navigate('/puzzles/summary')
              }}
            >
              See how it went
            </Button>
          }
        />
      </Frame>
    )
  }

  const lastInSet =
    runner.state !== null &&
    runner.state.config.goal !== null &&
    runner.state.results.length + 1 >= runner.state.config.goal

  const heading = (
    <div className="min-w-0 flex-1 leading-tight">
      <h1 className="truncate font-display text-xl font-medium sm:text-2xl">
        {showMeta && puzzle !== null ? puzzle.title : 'Find the move'}
      </h1>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn(
              'inline-block size-2.5 rounded-full ring-1 ring-foreground/40',
              solve?.userColor === 'black' ? 'bg-engine' : 'bg-paper',
            )}
          />
          {solve === null
            ? 'Loading'
            : `${solve.userColor === 'white' ? 'White' : 'Black'} to move`}
        </span>
        {puzzle === null ? null : showMeta ? (
          <PuzzleAttribution puzzle={puzzle} revealed />
        ) : (
          <button
            type="button"
            className="inline-flex min-h-11 items-center font-medium text-primary hover:underline sm:min-h-0"
            title="Theme and rating are hidden until you have played your move."
            onClick={() => {
              setRevealed(true)
            }}
          >
            Reveal theme
          </button>
        )}
      </div>
    </div>
  )

  const nextPuzzle = (): void => {
    setRevealed(false)
    setThinking(false)
    runner.next()
  }

  return (
    <Frame navigate={navigate} dots={runner.dots} heading={heading}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section
          className="mx-auto w-full max-w-[min(100%,calc(100dvh-210px))] min-w-0 space-y-2 lg:max-w-[min(100%,70vh)]"
          aria-label="Puzzle"
        >
          {thinking ? (
            <>
              <div className="overflow-hidden rounded-xl ring-1 ring-border">
                <Board
                  {...think.board}
                  coordinates
                  pieceSet={pieceSet}
                  label="Puzzle board, Think"
                />
              </div>
              <ThinkBar think={think} />
            </>
          ) : (
            <SolverBoard
              solve={solve}
              focus={runner.hint?.focus ?? []}
              onMove={runner.play}
              label="Puzzle board"
              announcement={announcementFor(runner.verdict, settled)}
            />
          )}
        </section>

        <aside className="grid min-w-0 content-start gap-3" aria-label="Puzzle panel">
          {thinking ? (
            <ThinkPanel think={think} exitLabel="Back to the puzzle" />
          ) : (
            <>
              {puzzle === null ? null : (
                <SolverFeedback
                  puzzle={puzzle}
                  verdict={runner.verdict}
                  solved={solve?.status === 'solved'}
                  ratingChange={runner.ratingChange}
                  settled={settled}
                  wrongMove={solve?.mistake?.san ?? null}
                  hint={runner.hint}
                  onNext={nextPuzzle}
                  onRetry={runner.retry}
                  lastInSet={lastInSet}
                />
              )}

              {settled ? (
                <Button variant="outline" className="h-11 justify-start" onClick={startThink}>
                  <Lightbulb aria-hidden className="size-4" />
                  Think about the other moves
                </Button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <HintLadder used={runner.hintUsed} onTake={runner.takeHint} disabled={settled} />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-11 text-muted-foreground sm:h-8"
                    onClick={runner.skip}
                    title="A skipped puzzle counts as a miss and comes back another day."
                  >
                    <SkipForward aria-hidden className="size-4" />
                    Skip
                  </Button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </Frame>
  )
}

function announcementFor(verdict: string, settled: boolean): string | undefined {
  if (verdict === 'solved') return "That's the idea. The puzzle is solved."
  if (verdict === 'missed') {
    return settled
      ? 'That was the wrong move. Move on when you are ready.'
      : 'That is the wrong move. Press Look again to take it back.'
  }
  if (verdict === 'correct') return 'Right so far. Your opponent is about to answer.'
  return undefined
}

function Frame({
  navigate,
  dots,
  heading,
  children,
}: {
  readonly navigate: NavigateTo
  readonly dots?: readonly ('solved' | 'missed' | 'current' | 'todo')[]
  /** Replaces the page title while a puzzle is on the board. */
  readonly heading?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-[1200px] min-w-0 p-4 sm:px-5 sm:py-5 lg:px-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Button
          variant="ghost"
          size="sm"
          className="h-11 sm:h-8"
          onClick={() => {
            navigate('/puzzles')
          }}
        >
          <ArrowLeft aria-hidden className="size-4" />
          Puzzles
        </Button>
        {heading ?? <h1 className="flex-1 font-display text-xl font-medium sm:text-2xl">Puzzle</h1>}
        {dots === undefined ? null : <ProgressDots dots={dots} />}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}
