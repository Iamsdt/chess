import { Link, useNavigate } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Flame, Snowflake } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { Board } from '@/board'
import { TODAYS_PLAN_KEY } from '@/coach/actions/use-action-ports'
import { usePublishCoachContext } from '@/coach/context/screen-context'
import {
  kvRepo,
  useAllAttempts,
  useAllSessions,
  useDueCount,
  useGames,
  useMistakes,
  useProfile,
  usePuzzlesByIds,
  useSettings,
  useStreak,
} from '@/data'
import { cn, useTheme } from '@/design'
import { emptyBoardShapes, toTimestamp, type Color, type Puzzle, type PuzzleId } from '@/domain'
import { pathProgress, planPath, viewStreak, type PathStep } from '@/features/habit'
import { buildProgress, practiceMsByDay, themeLabel } from '@/features/progress/progress-stats'
import { currentDay, loadDailyPuzzle } from '@/features/puzzles/puzzle-store'
import { startNewSession } from '@/features/puzzles/queue'
import { configFor } from '@/features/puzzles/session'

import { buildInsights, ratingTrend, todayIn, weekCells, type WeekCell } from './today-stats'

/** Returns a time-of-day greeting (morning, afternoon, evening) for the given hour. */
function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "Wednesday, December 2". */
function formatDateLabel(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

/** The step's letter and colour. Four steps at most, one candidate hue each. */
const DISCS = [
  { letter: 'A', tone: 'bg-cand-a' },
  { letter: 'B', tone: 'bg-cand-b' },
  { letter: 'C', tone: 'bg-cand-c' },
  { letter: 'D', tone: 'bg-cand-d' },
] as const

const ARROW_TONE = ['text-cand-a', 'text-cand-b', 'text-cand-c', 'text-cand-d'] as const

/** What a step is called inside the chain, where there is room for a word or two. */
function nodeName(step: PathStep): string {
  switch (step.id) {
    case 'daily-puzzle':
      return 'Daily puzzle'
    case 'puzzles':
      return 'Puzzles'
    case 'mistakes':
      return 'Mistakes'
    case 'play':
      return 'Play'
    case 'review':
      return 'Review a game'
    case 'weak-theme':
      return step.title
  }
}

/** The one place a step becomes a link or a button, so every step opens the same way. */
function StepAction({
  step,
  busy,
  onStart,
  className,
  label,
  children,
}: {
  readonly step: PathStep
  readonly busy: boolean
  readonly onStart: (step: PathStep) => void
  readonly className?: string
  readonly label?: string
  readonly children: ReactNode
}) {
  if (step.launch !== undefined) {
    return (
      <button
        type="button"
        className={className}
        aria-label={label}
        disabled={busy}
        onClick={() => {
          onStart(step)
        }}
      >
        {children}
      </button>
    )
  }
  if (step.gameId !== undefined) {
    return (
      <Link
        to="/games/review"
        search={{ id: step.gameId }}
        className={className}
        aria-label={label}
      >
        {children}
      </Link>
    )
  }
  return (
    <Link to={step.href} className={className} aria-label={label}>
      {children}
    </Link>
  )
}

/** A card with the prototype's little checker marker and a title. */
function CardHead({
  id,
  title,
  aside,
}: {
  readonly id: string
  readonly title: string
  readonly aside?: ReactNode
}) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3.5">
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-[3px] bg-[repeating-conic-gradient(var(--vb-dark)_0_25%,var(--vb-light)_0_50%)] bg-[length:14px_14px] ring-1 ring-foreground/20"
      />
      <h2 id={id} className="m-0 text-sm font-semibold">
        {title}
      </h2>
      {aside === undefined ? null : (
        <span className="ml-auto text-[12.5px] text-muted-foreground">{aside}</span>
      )}
    </div>
  )
}

const TCARD =
  'min-w-0 rounded-xl border bg-card text-card-foreground shadow-[0_1px_2px_rgba(20,35,28,0.06)]'

/** Where a theme's score sits: the same three bands as the prototype. */
function scoreTone(score: number): { readonly text: string; readonly fill: string } {
  if (score >= 60) return { text: 'text-q-best', fill: 'bg-q-best' }
  if (score >= 45) return { text: 'text-q-inaccuracy', fill: 'bg-q-inaccuracy' }
  return { text: 'text-q-blunder', fill: 'bg-q-blunder' }
}

const NO_SHAPES = emptyBoardShapes()

/**
 * Today (`/`): the daily launchpad, ported from `viewToday` in `prototype/redesign.html`.
 *
 * Everything on it is computed from what is stored:
 * - Today's path: the next two to four things worth doing, ticked off by the practice
 *   sessions that actually happened today (see `planPath`)
 * - The daily puzzle on a plain board: no arrows, no hints, no theme, so nothing is given away
 * - Mistakes waiting, puzzle rating with its 30-day trend, this week and the patterns
 *
 * A new user sees a calm, honest empty day, not someone else's progress.
 */
export function TodayScreen() {
  const profile = useProfile()
  const streak = useStreak()
  const { pieceSet } = useTheme()

  const settings = useSettings()
  const attempts = useAllAttempts()
  const sessions = useAllSessions()
  const games = useGames()
  const mistakes = useMistakes()
  const dueMistakes = useDueCount()
  const navigate = useNavigate()
  const [launching, setLaunching] = useState<string | null>(null)

  // Fixed per visit so every card agrees with the others while the page is open.
  const [nowMs] = useState(() => Date.now())

  const puzzleIds = useMemo(
    () => [...new Set((attempts ?? []).map((attempt) => attempt.puzzleId))] as PuzzleId[],
    [attempts],
  )
  const puzzles = usePuzzlesByIds(puzzleIds)

  const timeZone = profile?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = useMemo(() => todayIn(timeZone, nowMs), [timeZone, nowMs])
  const streakView = useMemo(() => viewStreak(streak, today), [streak, today])
  const week = useMemo<WeekCell[]>(
    () => weekCells(today, practiceMsByDay(sessions ?? [], attempts ?? [], timeZone), streak),
    [today, sessions, attempts, timeZone, streak],
  )
  const trend = useMemo(() => ratingTrend(attempts ?? [], nowMs), [attempts, nowMs])
  const goalMinutes = settings.dailyGoalMinutes
  const practisedMinutes = Math.round(streakView.todayMs / 60_000)

  const progress = useMemo(
    () =>
      buildProgress({
        now: toTimestamp(nowMs),
        range: '30d',
        timeZone,
        profile,
        streak,
        attempts: attempts ?? [],
        sessions: sessions ?? [],
        games: games ?? [],
        mistakes: mistakes ?? [],
        themeOf: new Map((puzzles ?? []).map((puzzle) => [puzzle.id, puzzle.theme])),
      }),
    [nowMs, timeZone, profile, streak, attempts, sessions, games, mistakes, puzzles],
  )

  const weakest = useMemo(
    () =>
      progress.skills.length >= 2
        ? [...progress.skills].sort((a, b) => a.score - b.score)[0]
        : undefined,
    [progress.skills],
  )

  /** The newest game still waiting for a review, and whether one was finished today. */
  const { reviewTarget, reviewedToday } = useMemo(() => {
    const newestFirst = [...(games ?? [])].sort((a, b) => b.startedAt - a.startedAt)
    const waiting = newestFirst.find(
      (game) => game.reviewState === 'not-reviewed' || game.reviewState === 'failed',
    )
    return {
      reviewTarget:
        waiting === undefined
          ? undefined
          : {
              id: waiting.id,
              opponent: (waiting.youPlay === 'white' ? waiting.black : waiting.white).name,
            },
      reviewedToday: newestFirst.some(
        (game) => game.reviewState === 'reviewed' && todayIn(timeZone, game.updatedAt) === today,
      ),
    }
  }, [games, timeZone, today])

  /** The plan Sage set for today, once the user confirmed it on the card; yesterday's is ignored. */
  const sagePlan = useLiveQuery(async () => {
    const plan = await kvRepo.get(TODAYS_PLAN_KEY)
    return plan?.day === today ? plan.items : null
  }, [today])

  const steps = useMemo(
    () =>
      planPath({
        todayKinds: (sessions ?? [])
          .filter((session) => session.day === today && session.state !== 'abandoned')
          .map((session) => session.kind),
        dueMistakes: dueMistakes ?? 0,
        totalMistakes: mistakes?.length ?? 0,
        weakestTheme:
          weakest === undefined
            ? undefined
            : { id: weakest.theme, label: themeLabel(weakest.theme) },
        reviewTarget,
        reviewedToday,
        dailyMinutes: goalMinutes,
      }),
    [sessions, today, dueMistakes, mistakes, weakest, reviewTarget, reviewedToday, goalMinutes],
  )
  const pathState = pathProgress(steps)
  const insights = useMemo(
    () => buildInsights(progress.skills, progress.heatmap),
    [progress.skills, progress.heatmap],
  )
  const dailyStep = steps.find((step) => step.id === 'daily-puzzle')

  // The day's puzzle, the same one the Daily step opens. `undefined` while it is being read,
  // `null` when the puzzle set is not on this device yet.
  const [daily, setDaily] = useState<Puzzle | null | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    void currentDay()
      .then((day) => loadDailyPuzzle(day))
      .then((puzzle) => {
        if (!cancelled) setDaily(puzzle ?? null)
      })
      .catch(() => {
        if (!cancelled) setDaily(null)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const dailySide: Color = daily?.fen.split(' ')[1] === 'b' ? 'black' : 'white'

  // Sage sees the daily puzzle's start position and is told it is a live puzzle, so the
  // answer never reaches it. Once the puzzle is done, Sage can talk about it freely.
  usePublishCoachContext(
    daily === null || daily === undefined
      ? null
      : {
          position: { fen: daily.fen, orientation: dailySide },
          look: dailyStep?.done === true ? 'Daily puzzle · solved' : 'Daily puzzle',
          panel: {
            ctx: 'Today · your plan',
            intro: 'Today’s plan is short: a puzzle, a few more, then a game.',
            introNote: 'Tell me if you’d rather spend the time on endgames instead.',
            tries: ['Plan my week', 'What are my weak spots?'],
          },
          ...(dailyStep?.done === true ? {} : { activePuzzle: { id: daily.id } }),
        },
  )

  const displayName = profile?.displayName
  const greeting = useMemo(() => getGreeting(), [])
  const dateLabel = useMemo(() => formatDateLabel(), [])
  const puzzleRating = profile?.puzzleRating
  const dueCount = dueMistakes ?? 0
  const weekDone = week.filter((cell) => cell.kind === 'done').length
  const playedToday = (sessions ?? []).some(
    (session) =>
      session.day === today && session.state !== 'abandoned' && session.kind === 'sparring',
  )
  const todayName = week.find((cell) => cell.kind === 'today' || cell.kind === 'done')

  /** Puzzle steps open their set first, so "Start" lands on a puzzle and not on a menu. */
  function startPuzzles(step: PathStep): void {
    const launch = step.launch
    if (launch === undefined || launching !== null) return
    setLaunching(step.id)
    const config =
      launch.kind === 'theme-puzzles'
        ? configFor('theme-puzzles', { theme: launch.theme })
        : configFor(launch.kind)
    void startNewSession(config)
      .catch(() => undefined)
      .then(() => navigate({ to: '/puzzles/solve' }))
      .finally(() => {
        setLaunching(null)
      })
  }

  const doneShare = pathState.total === 0 ? 0 : (pathState.done / pathState.total) * 100

  return (
    <div className="@container relative mx-auto w-full max-w-[880px] min-w-0 p-4 sm:p-6 lg:p-8">
      <section className="mb-5 flex flex-col items-start gap-3.5 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
        <div className="min-w-0">
          <h1
            aria-label="Today"
            className="text-[34px] leading-none font-medium tracking-tight sm:text-[44px]"
          >
            {greeting}
            {displayName === undefined ? null : (
              <>
                , <em className="text-primary">{displayName}</em>
              </>
            )}
          </h1>
          <p className="mt-2.5 text-sm text-muted-foreground">
            {dateLabel} ·{' '}
            <span className={cn('font-mono', dueCount > 0 ? 'text-q-blunder' : 'text-foreground')}>
              {dueCount}
            </span>{' '}
            {dueCount === 1 ? 'mistake' : 'mistakes'} waiting ·{' '}
            {streakView.current > 0 ? (
              <>
                <span className="font-mono text-foreground">{streakView.current}</span> day streak
              </>
            ) : (
              'start your streak today'
            )}
          </p>
        </div>
        <Link
          to="/play"
          className="btn btn-default btn-lg h-12 w-full sm:h-11 sm:w-auto"
          aria-label="New game"
        >
          New game
        </Link>
      </section>

      <div className="grid min-w-0 gap-3.5">
        {/* Today's path */}
        <section
          className={cn(
            TCARD,
            'flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:gap-4',
          )}
          aria-labelledby="path-h"
        >
          <div className="shrink-0">
            <h2 id="path-h" className="m-0 text-base font-semibold whitespace-nowrap">
              Today's path
            </h2>
            <p className="mt-0.5 font-mono text-xs leading-snug text-muted-foreground">
              {pathState.done} of {pathState.total} done · {practisedMinutes} of {goalMinutes} min
              today
            </p>
          </div>
          <ol className="m-0 flex min-w-0 flex-1 list-none items-start justify-between p-0 md:items-center">
            {steps.map((step, index) => {
              const disc = DISCS[index] ?? DISCS[3]
              const last = index === steps.length - 1
              return (
                <li
                  key={step.id}
                  className={cn('flex min-w-0 items-start md:items-center', !last && 'flex-1')}
                >
                  <StepAction
                    step={step}
                    busy={launching !== null}
                    onStart={startPuzzles}
                    label={`${step.title}, ${String(step.minutes)} min${step.done ? ', done' : ''}`}
                    className="flex min-h-11 min-w-11 shrink-0 flex-col items-center gap-1.5 rounded-lg px-1 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60 md:flex-row md:gap-2 md:text-left"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'relative grid size-[30px] shrink-0 place-items-center rounded-full font-mono text-[13px] font-semibold text-background',
                        disc.tone,
                      )}
                    >
                      {disc.letter}
                      {step.done ? (
                        <span className="absolute -right-1 -bottom-1 grid size-[15px] place-items-center rounded-full bg-q-best text-white ring-2 ring-card">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 text-[11.5px] text-muted-foreground md:text-[12.5px]">
                      <b className="block max-w-[11ch] text-[12.5px] leading-tight font-medium text-foreground md:max-w-none md:text-[13px]">
                        {nodeName(step)}
                      </b>
                      {step.minutes} min{step.done ? ' · done' : ''}
                    </span>
                  </StepAction>
                  {last ? null : (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 14"
                      preserveAspectRatio="none"
                      className={cn(
                        'mx-1 mt-4 h-3.5 min-w-3.5 flex-1 overflow-visible opacity-85 md:mx-1.5 md:mt-0',
                        ARROW_TONE[index] ?? ARROW_TONE[3],
                      )}
                    >
                      <line
                        x1="0"
                        y1="7"
                        x2="90"
                        y2="7"
                        stroke="currentColor"
                        strokeWidth="3"
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                      />
                      <path d="M88 1l10 6-10 6z" fill="currentColor" />
                    </svg>
                  )}
                </li>
              )
            })}
          </ol>
        </section>

        {sagePlan === undefined || sagePlan === null ? null : (
          <section className={cn(TCARD, 'px-4 py-3')} aria-labelledby="sage-plan-h">
            <h2 id="sage-plan-h" className="m-0 text-base font-semibold">
              Sage's plan for today
            </h2>
            <ol className="m-0 mt-2 grid list-decimal gap-1 pl-5 text-sm text-muted-foreground marker:text-faint">
              {sagePlan.map((item) => (
                <li key={item}>
                  <span className="text-foreground">{item}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* The daily puzzle, on a plain board: no arrows, no hints, nothing about the answer. */}
        {daily === undefined ? null : (
          <section
            className={cn(
              TCARD,
              '@container/hero grid gap-4 p-3.5 @2xl:grid-cols-[auto_minmax(0,1fr)] @2xl:gap-5.5 @2xl:p-4.5',
            )}
            aria-labelledby="daily-h"
          >
            {daily === null ? (
              <div className="col-span-full">
                <h2 id="daily-h" className="m-0 text-base font-semibold">
                  Daily puzzle
                </h2>
                <p className="mt-1 max-w-[52ch] text-sm text-muted-foreground">
                  The puzzle set is not on this device yet, so there is no puzzle for today. It is
                  about 3.6 MB and works offline once it is in.
                </p>
                <Link to="/puzzles" className="btn btn-default btn-lg mt-3">
                  Bring in the puzzles
                </Link>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-center gap-2 [--bs:min(352px,calc(100cqw-58px))] @2xl:justify-start">
                  <div
                    role="img"
                    aria-label={`Path progress: ${String(pathState.done)} of ${String(pathState.total)} done`}
                    className="relative h-(--bs) w-[18px] shrink-0 overflow-hidden rounded-[5px] border bg-engine"
                  >
                    <i
                      className="absolute inset-x-0 bottom-0 bg-paper"
                      style={{ height: `${String(doneShare)}%` }}
                    />
                    {Array.from({ length: Math.max(0, pathState.total - 1) }, (_unused, k) => (
                      <u
                        key={k}
                        className="absolute inset-x-0 h-px bg-engine-foreground/60 no-underline"
                        style={{ bottom: `${String(((k + 1) / pathState.total) * 100)}%` }}
                      />
                    ))}
                    <em className="absolute inset-x-0 top-1 mx-auto w-full text-center font-mono text-[9.5px] leading-none font-semibold text-engine-foreground not-italic mix-blend-difference [writing-mode:vertical-rl]">
                      {pathState.done} / {pathState.total}
                    </em>
                  </div>
                  <div className="w-(--bs) shrink-0 overflow-hidden rounded-lg ring-1 ring-border">
                    <Board
                      fen={daily.fen}
                      orientation={dailySide}
                      movable="none"
                      shapes={NO_SHAPES}
                      pieceSet={pieceSet}
                      coordinates={false}
                      label={`Daily puzzle: ${dailySide === 'white' ? 'White' : 'Black'} to move`}
                    />
                  </div>
                </div>

                <div className="flex min-w-0 flex-col">
                  <p className="m-0 flex items-center gap-2.5 font-mono text-[11px] leading-none font-medium tracking-[0.12em] text-muted-foreground uppercase">
                    <span
                      aria-hidden="true"
                      className="grid size-[22px] place-items-center rounded-full bg-cand-a text-[11px] text-background"
                    >
                      A
                    </span>
                    Daily puzzle · 2 min
                  </p>
                  <h3
                    id="daily-h"
                    className="mt-3 mb-1 font-display text-[34px] leading-none font-medium tracking-tight @2xl:text-[40px]"
                  >
                    Find the best move
                  </h3>
                  <p className="m-0 mb-3.5 text-sm text-muted-foreground">
                    The same puzzle for everyone today, whatever your rating.
                  </p>
                  <div className="mb-4 flex flex-wrap gap-2">
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border bg-secondary px-2.5 text-[12.5px]">
                      <i
                        aria-hidden="true"
                        className={cn(
                          'size-2.5 rounded-full ring-1',
                          dailySide === 'black'
                            ? 'bg-engine ring-foreground/40'
                            : 'bg-paper ring-foreground/55',
                        )}
                      />
                      {dailySide === 'white' ? 'White' : 'Black'} to move
                    </span>
                    <span className="inline-flex h-7 items-center rounded-[7px] border bg-secondary px-2.5 text-[12.5px]">
                      {dailyStep?.done === true ? 'Solved' : 'Not done'}
                    </span>
                  </div>
                  <div
                    className="mb-3.5 rounded-[10px] border bg-secondary px-3.5 pt-3 pb-1"
                    aria-label="Before you move"
                  >
                    <p className="m-0 mb-1 font-mono text-[11px] leading-none font-medium tracking-[0.12em] text-muted-foreground uppercase">
                      Before you move
                    </p>
                    <ul className="m-0 list-none p-0">
                      {(
                        [
                          ['Checks', 'Every check you have, including ones that give up material'],
                          [
                            'Captures',
                            'What can be taken, and what each capture leaves undefended',
                          ],
                          [
                            'Threats',
                            'What your opponent wants to do next, and which of your pieces it touches',
                          ],
                        ] as const
                      ).map(([name, text], i) => (
                        <li
                          key={name}
                          className="grid grid-cols-[22px_70px_minmax(0,1fr)] items-baseline gap-2 border-t py-2.5 text-[13px] leading-snug text-muted-foreground first:border-t-0 @md:grid-cols-[22px_78px_minmax(0,1fr)] @md:gap-2.5"
                        >
                          <span className="grid size-[22px] place-items-center self-start rounded-md bg-accent font-mono text-[11px] leading-none font-semibold text-accent-foreground">
                            {i + 1}
                          </span>
                          <b className="font-display text-[17px] leading-tight font-medium text-foreground">
                            {name}
                          </b>
                          <span>{text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <p className="m-0 mb-4 text-[12.5px] leading-normal text-muted-foreground">
                    <span className="mb-1 block font-mono text-[10.5px] leading-none font-medium tracking-[0.12em] text-faint uppercase">
                      Source
                    </span>
                    Lichess open puzzle database. Theme and rating show once you have played.
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-3">
                    {dailyStep === undefined ? null : (
                      <button
                        type="button"
                        className="btn btn-default btn-lg"
                        disabled={launching !== null}
                        onClick={() => {
                          startPuzzles(dailyStep)
                        }}
                      >
                        Start puzzle
                      </button>
                    )}
                    <small className="font-mono text-xs text-muted-foreground">~2 min</small>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        <div className="grid min-w-0 grid-cols-1 gap-3.5 md:grid-cols-2">
          <section className={cn(TCARD, 'flex items-center gap-3.5 p-4')} aria-labelledby="rush-h">
            <div className="min-w-0 flex-1">
              <p className="m-0 font-mono text-[11px] leading-none font-medium tracking-widest text-muted-foreground uppercase">
                Puzzle rush · 3 or 5 min
              </p>
              <h3 id="rush-h" className="mt-1.5 mb-0.5 text-base font-semibold">
                Three in a row
              </h3>
              <p className="m-0 text-[13px] text-muted-foreground">
                Beat the clock. Three strikes and the run is over.
              </p>
              <div className="mt-3 flex gap-1.5" role="img" aria-label="Three strikes allowed">
                {[0, 1, 2].map((n) => (
                  <b
                    key={n}
                    aria-hidden="true"
                    className="grid size-6 place-items-center rounded-[5px] border bg-[repeating-conic-gradient(var(--secondary)_0_25%,transparent_0_50%)] bg-[length:12px_12px] font-mono text-xs leading-none font-medium text-faint"
                  >
                    ×
                  </b>
                ))}
              </div>
            </div>
            <Link
              to="/puzzles/rush"
              className="btn btn-outline h-11 self-end"
              aria-label="Start puzzle rush"
            >
              Start
            </Link>
          </section>

          <section className={cn(TCARD, 'flex items-center gap-3.5 p-4')} aria-labelledby="play-h">
            <div className="min-w-0 flex-1">
              <p className="m-0 font-mono text-[11px] leading-none font-medium tracking-widest text-muted-foreground uppercase">
                Play · 10 min
              </p>
              <h3 id="play-h" className="mt-1.5 mb-0.5 text-base font-semibold">
                Game vs Stockfish
              </h3>
              <p className="m-0 text-[13px] text-muted-foreground">
                Practice that counts. Reviewed afterwards.
              </p>
              {playedToday ? (
                <span className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-q-best">
                  <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                  Played today
                </span>
              ) : null}
            </div>
            <Link
              to={playedToday ? '/games' : '/play'}
              className="btn btn-outline h-11 self-end"
              aria-label={playedToday ? 'Review your games' : 'Start a game'}
            >
              {playedToday ? 'Review' : 'Start'}
            </Link>
          </section>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3.5 md:grid-cols-2">
          <section className={cn(TCARD, 'pb-1')} aria-labelledby="mist-h">
            <CardHead
              id="mist-h"
              title="Mistakes to review"
              aside={
                (mistakes?.length ?? 0) === 0 ? undefined : (
                  <Link
                    to="/mistakes"
                    className="inline-flex min-h-11 items-center hover:text-foreground"
                  >
                    All {mistakes?.length ?? 0} →
                  </Link>
                )
              }
            />
            <div className="mt-1">
              {(mistakes?.length ?? 0) === 0 ? (
                <p className="m-0 p-4 text-[13px] text-muted-foreground">
                  Nothing saved yet. Review a game and the ideas you missed land here.
                </p>
              ) : (
                (mistakes ?? []).slice(0, 3).map((mistake) => (
                  <Link
                    key={mistake.id}
                    to="/mistakes"
                    className="flex min-h-11 items-center gap-3 border-t px-4 py-2.5 first:border-t-0 hover:bg-accent/50"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-[30px] shrink-0 place-items-center rounded-[7px] bg-destructive-soft font-mono text-[15px] leading-none font-semibold text-q-blunder ring-1 ring-q-blunder/40 ring-inset"
                    >
                      ?
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block font-mono text-[14.5px] leading-tight font-medium">
                        {mistake.playedSan}
                      </b>
                      <span className="block truncate text-[12.5px] text-muted-foreground">
                        {mistake.originLabel ?? 'From one of your games.'}
                      </span>
                    </span>
                    <span className="btn h-8 border border-q-blunder/50 px-3 text-xs">Fix</span>
                  </Link>
                ))
              )}
            </div>
            {(mistakes?.length ?? 0) === 0 ? null : (
              <p className="m-0 px-4 pt-2 pb-3 text-[12.5px] text-muted-foreground">
                {dueCount} due · {mistakes?.length ?? 0} saved
              </p>
            )}
          </section>

          <section className={cn(TCARD, 'pb-4')} aria-labelledby="rate-h">
            <CardHead id="rate-h" title="Puzzle rating" aside="30 days" />
            <div className="flex items-baseline gap-2.5 px-4 pt-2.5">
              <b className="font-display text-[38px] leading-none font-medium tracking-tight tabular-nums">
                {puzzleRating ?? '—'}
              </b>
              {trend.change === undefined ? null : (
                <span
                  className={cn(
                    'font-mono text-[13px] leading-none font-semibold',
                    trend.change >= 0 ? 'text-q-best' : 'text-q-blunder',
                  )}
                >
                  {trend.change > 0 ? '+' : ''}
                  {trend.change}
                </span>
              )}
            </div>
            {trend.path === undefined ? null : (
              <svg
                className="mx-4 mt-2 h-14 w-[calc(100%-2rem)]"
                viewBox="0 0 240 56"
                preserveAspectRatio="none"
                role="img"
                aria-label={`Puzzle rating over the last 30 days, ${trend.change !== undefined && trend.change < 0 ? 'down' : 'up'} ${String(Math.abs(trend.change ?? 0))}`}
              >
                <path
                  d={trend.path}
                  fill="none"
                  stroke="var(--foreground)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}
            <p className="m-0 px-4 pt-2 text-[12.5px] text-muted-foreground">
              {trend.change === undefined
                ? 'Solve a few rated puzzles and your 30-day trend appears here.'
                : trend.change >= 0
                  ? `Up ${String(trend.change)} points in the last 30 days.`
                  : `Down ${String(Math.abs(trend.change))} points in the last 30 days. Rough weeks happen.`}
            </p>
          </section>
        </div>

        {/* This week */}
        <section className={TCARD} aria-labelledby="week-h">
          <CardHead
            id="week-h"
            title="This week"
            aside={<span className="font-mono">{weekDone} / 7 days</span>}
          />
          <ol
            className="m-0 grid list-none grid-cols-7 gap-1.5 p-4 pb-3 sm:gap-2"
            aria-label="This week"
          >
            {week.map((cell, i) => (
              <li
                key={cell.name}
                className={cn(
                  'flex min-w-0 flex-col gap-1.5 text-center font-mono text-[10.5px] leading-none font-medium text-faint',
                  cell.kind === 'today' && 'text-primary',
                )}
              >
                <span className="sr-only">
                  {cell.name}:{' '}
                  {cell.kind === 'done'
                    ? 'practised'
                    : cell.kind === 'freeze'
                      ? 'covered by a freeze'
                      : cell.kind === 'today'
                        ? 'today, not yet'
                        : cell.kind === 'missed'
                          ? 'rest day'
                          : 'still to come'}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-auto grid aspect-square w-full max-w-14 place-items-center text-[11px] text-muted-foreground',
                    i % 2 === 0 ? 'bg-foreground/[0.04]' : 'bg-foreground/[0.1]',
                    cell.kind === 'done' && 'bg-primary text-primary-foreground',
                    cell.kind === 'freeze' && 'bg-sky text-sky-ink',
                    cell.kind === 'today' && 'text-foreground ring-2 ring-primary ring-inset',
                  )}
                >
                  {cell.kind === 'done' && <Flame className="size-4" />}
                  {cell.kind === 'freeze' && <Snowflake className="size-4" />}
                  {cell.kind === 'today' && `${String(cell.minutes)}/${String(goalMinutes)}`}
                </span>
                <span aria-hidden="true">{cell.letter}</span>
              </li>
            ))}
          </ol>
          <p className="m-0 px-4 pb-3.5 text-[12.5px] text-muted-foreground">
            {weekDone > 0
              ? `${String(weekDone)} active day${weekDone > 1 ? 's' : ''} so far.`
              : 'No active day yet.'}{' '}
            Today is <span className="font-mono text-primary">{todayName?.name.slice(0, 3)}</span>.
          </p>
        </section>

        {/* Patterns */}
        <section className={cn(TCARD, 'pb-3')} aria-labelledby="ins-h">
          <CardHead
            id="ins-h"
            title="Patterns this month"
            aside={
              <Link
                to="/progress"
                className="inline-flex min-h-11 items-center hover:text-foreground"
              >
                Growth →
              </Link>
            }
          />
          {progress.skills.length === 0 ? (
            <p className="m-0 px-4 pt-3 pb-2 text-[13px] text-muted-foreground">
              Practise a few puzzles in different themes, and play and review a game or two. What
              you are strong at, and what needs a little love, shows up here.
            </p>
          ) : (
            <>
              <ul className="m-0 grid list-none grid-cols-2 gap-2 p-3 pb-1 md:grid-cols-3">
                {progress.skills.slice(0, 6).map((skill) => {
                  const tone = scoreTone(skill.score)
                  return (
                    <li key={skill.theme} className="flex min-w-0 flex-col items-start gap-2 p-2.5">
                      <b className="text-[13px] leading-tight font-semibold">
                        {themeLabel(skill.theme)}
                      </b>
                      <span
                        className={cn(
                          'font-mono text-xl leading-none tracking-tight tabular-nums',
                          tone.text,
                        )}
                      >
                        {skill.score}%
                      </span>
                      <div
                        role="img"
                        aria-label={`${themeLabel(skill.theme)} ${String(skill.score)} percent`}
                        className="h-1.5 w-full overflow-hidden rounded-[3px] bg-secondary ring-1 ring-border ring-inset"
                      >
                        <i
                          className={cn('block h-full rounded-[3px]', tone.fill)}
                          style={{ width: `${String(skill.score)}%` }}
                        />
                      </div>
                      <small className="text-[11.5px] text-muted-foreground">
                        {skill.attempts} {skill.attempts === 1 ? 'attempt' : 'attempts'}
                      </small>
                    </li>
                  )
                })}
              </ul>
              {insights.length === 0 ? null : (
                <ul className="m-0 mt-1 grid list-none gap-3 border-t px-4 pt-3 pb-1">
                  {insights.map((insight) => (
                    <li key={insight.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <div className="min-w-0 flex-1 basis-56">
                        <h3 className="m-0 text-sm font-semibold">{insight.title}</h3>
                        <p className="m-0 text-[13px] text-muted-foreground">{insight.body}</p>
                      </div>
                      {insight.action === undefined ? null : (
                        <Link
                          to={insight.action.to}
                          className="btn btn-outline h-11 px-3 text-xs sm:h-9"
                        >
                          {insight.action.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
