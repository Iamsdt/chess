import { Download, RefreshCw, TriangleAlert } from 'lucide-react'
import { useCallback, useState } from 'react'

import { Button, cn, EmptyState, PageHeader } from '@/design'

import { ProgressDots } from '../components/progress-dots'
import { ThemeMasteryGrid } from '../components/theme-mastery-grid'
import { Tile } from '../components/tile'
import { createContentImportPort, type PuzzleImportPort } from '../ports'
import { startNewSession } from '../queue'
import { configFor, progressDots } from '../session'
import { usePuzzleHub, usePuzzleImport } from '../use-puzzle-hub'

import { formatPercent } from './format'

import type { NavigateTo } from './navigation'
import type { ReactNode } from 'react'

/**
 * The Puzzles hub: where the user is, and the four ways in.
 *
 * Ported from `prototype/puzzles.html`. The numbers are real — rating, solve rate, theme
 * mastery, personal bests — and every one of them comes from the user's own attempts.
 * There are no leaderboards here and no comparisons with anybody else, which is why the
 * bests section says so out loud.
 */
export interface PuzzlesHubProps {
  readonly navigate: NavigateTo
  /** Injected so a test can stand in for a 3.6 MB download. */
  readonly importPort?: PuzzleImportPort
}

export function PuzzlesHub({ navigate, importPort }: PuzzlesHubProps) {
  const hub = usePuzzleHub()
  const [port] = useState<PuzzleImportPort>(() => importPort ?? createContentImportPort())
  const { reload } = hub
  const importing = usePuzzleImport(port, reload)
  const [starting, setStarting] = useState<string | null>(null)

  const practiseTheme = useCallback(
    (theme: string) => {
      setStarting(theme)
      // The hand-off to the solver is the open session, not a route parameter, so it
      // survives the reload the user might do on the way.
      void startNewSession(configFor('theme-puzzles', { theme })).then(() => {
        navigate('/puzzles/solve')
      })
    },
    [navigate],
  )

  const header = (
    <PageHeader
      title="Puzzles"
      description="Short sets, tuned to you. Play the move, don’t just read it. After each one you can Think about the moves you didn’t play."
      actions={
        <Button
          className="btn btn-default h-11 sm:h-9"
          onClick={() => {
            navigate('/puzzles/rush')
          }}
        >
          Puzzle rush
        </Button>
      }
    />
  )

  if (hub.status === 'loading') {
    return (
      <div className="page @container">
        {header}
        <p className="mt-8 text-sm text-muted-foreground" role="status">
          Reading your puzzle history…
        </p>
      </div>
    )
  }

  if (hub.status === 'error' || hub.data === undefined) {
    return (
      <div className="page @container">
        {header}
        <EmptyState
          className="mt-6"
          icon={TriangleAlert}
          title="Your puzzle data would not open"
          description={hub.error ?? 'Something went wrong reading this device’s storage.'}
          action={
            <Button onClick={hub.reload}>
              <RefreshCw aria-hidden className="size-4" />
              Try again
            </Button>
          }
        />
      </div>
    )
  }

  const data = hub.data

  if (data.stats.total === 0) {
    return (
      <div className="page @container">
        {header}
        <EmptyState
          className="mt-6"
          icon={Download}
          title="The puzzles are not on this device yet"
          description="Ten thousand puzzles from the Lichess open database, about 3.6 MB. They stay on this device and work offline once they are in."
          action={
            <div className="flex flex-col items-center gap-2">
              <Button
                className="btn btn-default"
                onClick={importing.start}
                disabled={importing.status === 'running'}
              >
                {importing.status === 'running' ? 'Bringing them in…' : 'Bring in the puzzles'}
              </Button>
              {importing.progress === null ? null : (
                <p className="text-xs text-muted-foreground" role="status">
                  {importing.progress.band ?? 'Reading the index'} ·{' '}
                  {importing.progress.puzzlesImported} imported
                </p>
              )}
              {importing.message === null ? null : (
                <p className="text-xs text-destructive">{importing.message}</p>
              )}
            </div>
          }
        />
      </div>
    )
  }

  const resume = data.resume
  const dots = resume === null ? [] : progressDots(resume.state)
  const done = resume === null ? 0 : resume.state.results.length
  const goal = resume?.state.config.goal ?? 10
  const dailySolved = data.daily?.attempt?.solved === true

  const startDaily = (): void => {
    setStarting('daily')
    void startNewSession(configFor('daily-puzzle')).then(() => {
      navigate('/puzzles/solve')
    })
  }

  return (
    <div className="page @container">
      {header}

      <section className="card mt-5 p-3 sm:mt-6 sm:p-4" aria-label="Your numbers">
        <div className="grid grid-cols-2 gap-2.5 @[640px]:grid-cols-4">
          <Tile
            tone="cand-b"
            label="Puzzle rating"
            value={Math.round(data.rating.rating)}
            sub={`Highest ${String(data.bests.highestRating)}`}
          />
          <Tile
            tone="cand-c"
            label="Solve rate"
            value={formatPercent(data.solveRate)}
            sub="Last 50 puzzles"
          />
          <Tile
            tone="cand-a"
            label="Best rush"
            value={Math.max(data.bests.rush3, data.bests.rush5)}
            sub="Solved in one run"
          />
          <Tile
            tone="cand-d"
            label="Solve streak"
            value={data.bests.solveStreak}
            sub="First tries in a row"
          />
        </div>
      </section>

      <SectionHead id="train-h" title="Ways to train" />
      <div className="grid gap-3.5 @[560px]:grid-cols-2 @[860px]:grid-cols-3">
        <ItemCard
          code="AD"
          pill={resume === null ? 'Fresh set' : `${String(done)} of ${String(goal)}`}
          title="Adaptive set"
          sub={
            data.focusTheme === null
              ? 'Ten puzzles tuned to a 75% solve rate. No clock.'
              : `Ten puzzles tuned to a 75% solve rate. Leans on ${data.focusTheme} today.`
          }
          foot={`${data.rung.band[0]?.toUpperCase() ?? ''}${data.rung.band.slice(1)} band, rung ${String(data.rung.subLevel)}`}
          go={resume === null ? 'Start' : 'Continue'}
          onGo={() => {
            navigate('/puzzles/solve')
          }}
        >
          {dots.length === 0 ? null : <ProgressDots className="mt-3" dots={dots} shape="bar" />}
        </ItemCard>
        {data.daily === null ? null : (
          <ItemCard
            code="DP"
            pill={dailySolved ? 'Solved' : 'Waiting'}
            ok={dailySolved}
            title="Daily puzzle"
            sub={
              dailySolved
                ? 'A new one arrives tomorrow morning.'
                : 'The same puzzle for everyone today, whatever your rating.'
            }
            foot="One position"
            go={dailySolved ? 'Again' : 'Start'}
            onGo={startDaily}
          />
        )}
        <ItemCard
          code="RU"
          pill="3 or 5 min"
          title="Puzzle rush"
          sub="Solve as many as you can. Three strikes and the run is over."
          foot={`Best: ${String(Math.max(data.bests.rush3, data.bests.rush5))}`}
          go="Start"
          onGo={() => {
            navigate('/puzzles/rush')
          }}
        />
        <ItemCard
          code="SV"
          pill="No clock"
          title="Survival"
          sub="Puzzles keep coming until three misses."
          foot={`Best: ${String(data.bests.survival)}`}
          go="Start"
          onGo={() => {
            navigate('/puzzles/rush')
          }}
        />
      </div>

      <section className="@container" aria-labelledby="themes-heading">
        <SectionHead id="themes-heading" title="Themes" note="Choose one to practise it" />
        {data.mastery.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Solve a few puzzles and your themes will show up here, weakest first.
          </p>
        ) : (
          <ThemeMasteryGrid mastery={data.mastery} onPractise={practiseTheme} />
        )}
        {starting === null ? null : (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            {starting === 'daily'
              ? 'Opening today’s puzzle…'
              : `Putting a ${starting} set together…`}
          </p>
        )}
      </section>
    </div>
  )
}

function SectionHead({
  id,
  title,
  note,
}: {
  readonly id: string
  readonly title: string
  readonly note?: string
}) {
  return (
    <div className="mt-7 mb-3 flex items-baseline gap-2">
      <h2 id={id} className="m-0 text-[17px] font-semibold tracking-tight">
        {title}
      </h2>
      {note === undefined ? null : <span className="text-[13px] text-faint">{note}</span>}
    </div>
  )
}

/** The prototype's `.card.item`: a code, a state pill, a title, a line, a footer with the verb. */
function ItemCard({
  code,
  pill,
  ok = false,
  title,
  sub,
  foot,
  go,
  onGo,
  children,
}: {
  readonly code: string
  readonly pill: string
  readonly ok?: boolean
  readonly title: string
  readonly sub: string
  readonly foot: string
  readonly go: string
  readonly onGo: () => void
  readonly children?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onGo}
      className="card card-hover flex min-h-11 min-w-0 cursor-pointer flex-col p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">{code}</span>
        <span
          className={cn(
            'inline-flex h-6 items-center rounded-full border px-2.5 text-xs whitespace-nowrap',
            ok ? 'text-q-best' : 'text-muted-foreground',
          )}
        >
          {pill}
        </span>
      </span>
      <span className="mt-2 text-[15px] font-semibold">{title}</span>
      <span className="text-[13px] text-muted-foreground">{sub}</span>
      {children}
      <span aria-hidden="true" className="h-3" />
      <span className="mt-auto flex justify-between gap-2 border-t pt-3 text-[12.5px] text-muted-foreground [&>*:first-child]:mt-0">
        <span className="min-w-0">{foot}</span>
        <span className="shrink-0 font-medium text-foreground">{go} →</span>
      </span>
    </button>
  )
}
