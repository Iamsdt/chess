import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Lightbulb,
  RotateCcw,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { Board, type BoardMove } from '@/board'
import { usePublishCoachContext } from '@/coach/context/screen-context'
import { Button, cn, PageHeader, useTheme } from '@/design'
import { emptyBoardShapes, toUci } from '@/domain'
import type { BoardShapes, MistakeEntry, Uci } from '@/domain'
import type { Engine } from '@/engine'
import { EvalBar } from '@/features/analysis/eval-bar'
import { loadItemFor, reviewCard, saveReviewedCard } from '@/features/srs'
import {
  legalMovesOf,
  linePositions,
  moveLabel,
  numberedLine,
  sideName,
  thinkNotes,
  ThinkBar,
  ThinkPanel,
  thinkSageCopy,
  useThink,
  type LinePosition,
  type ThinkNote,
} from '@/think'

import { useRefutation } from './use-refutation'

/**
 * One mistake being fixed (prototype `viewMistakes(id)`): the position before the move
 * went wrong, with a faded arrow on what was played.
 *
 * - Play a better move and it is fixed (the card is scheduled as recalled).
 * - "Why is it bad?" plays the learner's move, then steps the engine's best reply line
 *   move by move; Sage's note for it is built from that line.
 * - "Think instead" is the shared Think mode on the same position.
 */

type Mode = 'solve' | 'why' | 'think'

export interface MistakeFixProps {
  readonly mistake: MistakeEntry
  readonly onExit: () => void
  /** Injected by tests so the screen can run against a fake engine with no worker. */
  readonly engine?: Engine | undefined
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

const SIDE_CLASS = 'min-w-0'

export function MistakeFix({ mistake, onExit, engine }: MistakeFixProps) {
  const { pieceSet } = useTheme()
  const [mode, setMode] = useState<Mode>('solve')
  const [solved, setSolved] = useState<LinePosition | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const [attempt, setAttempt] = useState(0)

  const { fen, yourColor: color } = mistake
  const toMove = color
  const playedSan = mistake.playedSan
  const skipped = mistake.playedUci === mistake.bestUci
  const title = mistake.originLabel ?? `Move ${String(mistake.moveNumber ?? 1)}`
  const legal = useMemo(() => legalMovesOf(fen), [fen])
  const legalMap = useMemo(() => {
    const map = new Map<BoardMove['from'], BoardMove['to'][]>()
    for (const move of legal) map.set(move.from, [...(map.get(move.from) ?? []), move.to])
    return map
  }, [legal])

  const why = mode === 'why'
  const refutation = useRefutation({
    engine,
    fen,
    playedUci: mistake.playedUci,
    mover: color,
    enabled: why && !skipped,
    attempt,
  })
  const line = refutation.refutation?.positions ?? null
  // Step 0 is the position before the move, 1 the position after it, then the reply line.
  const lastStep = line === null ? 0 : line.length - 1
  const at = Math.min(step, lastStep)

  const enterWhy = useCallback(() => {
    setStep(1)
    setMode('why')
  }, [])
  const leaveWhy = useCallback(() => {
    setStep(0)
    setMode('solve')
  }, [])

  // Sage's note for the engine line, for as long as the line is on screen.
  const note = refutation.refutation?.note
  useEffect(() => {
    if (!why || note === undefined) return
    const entry: ThinkNote = {
      letter: '×',
      kind: 'cand-d',
      san: playedSan,
      evalText: refutation.refutation?.evalText ?? '',
      text: note,
      source: 'engine',
    }
    thinkNotes.set([entry])
    return () => {
      thinkNotes.clear()
    }
  }, [why, note, playedSan, refutation.refutation?.evalText])

  useEffect(() => {
    if (!why || line === null) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      const next: Readonly<Record<string, number | undefined>> = {
        ArrowLeft: Math.max(0, at - 1),
        ArrowRight: Math.min(lastStep, at + 1),
        Home: 0,
        End: lastStep,
      }
      const target = next[event.key]
      if (target === undefined) return
      event.preventDefault()
      setStep(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [why, line, at, lastStep])

  const shownFen = solved?.fen ?? fen
  const stepFen = why && line !== null ? (line[at]?.fen ?? fen) : shownFen
  usePublishCoachContext(
    mode === 'think'
      ? null
      : {
          position: { fen: stepFen, orientation: color },
          look: `Mistake · ${title}`,
          panel: {
            ctx: `Mistake · ${title}`,
            intro: skipped
              ? 'You skipped this one. Find a better move; I will hold my comments until you try.'
              : `In this game you played ${playedSan}. Find something better. I will hold my comments until you try.`,
            tries: ['What did I miss here?'],
          },
        },
  )

  const onMove = useCallback(
    (move: BoardMove) => {
      if (solved !== null) return
      const uci: Uci = toUci(`${move.from}${move.to}${move.promotion ?? ''}`)
      const played = linePositions(fen, [uci])[1]
      const san = played?.san ?? uci
      if (uci === mistake.bestUci) {
        if (played !== undefined) setSolved(played)
        setFeedback(null)
        void (async () => {
          const item = await loadItemFor(mistake.id, new Date())
          if (!item.ok || item.value === undefined) return
          const { card } = item.value
          await saveReviewedCard(card, reviewCard(card, 'good', new Date()), new Date())
        })()
        return
      }
      setFeedback(
        uci === mistake.playedUci
          ? `${san} is the move from the game. Try another.`
          : `${san} is not the idea this position is about. Try again.`,
      )
    },
    [solved, fen, mistake.bestUci, mistake.playedUci, mistake.id],
  )

  const playedArrow = useMemo(() => {
    const from = mistake.playedUci.slice(0, 2)
    const to = mistake.playedUci.slice(2, 4)
    return { from, to }
  }, [mistake.playedUci])

  const shapes = useMemo<BoardShapes>(() => {
    const next = emptyBoardShapes()
    if (why && line !== null) {
      const here = line[at]
      const nx = line[at + 1]
      if (here?.last != null) next.highlight = [here.last.from, here.last.to]
      if (nx?.last != null) {
        next.arrows = [{ from: nx.last.from, to: nx.last.to, kind: at === 0 ? 'threat' : 'sage' }]
      }
    } else if (solved !== null) {
      if (solved.last != null) next.highlight = [solved.last.from, solved.last.to]
    } else if (!skipped) {
      next.arrows = [
        {
          from: playedArrow.from as BoardMove['from'],
          to: playedArrow.to as BoardMove['to'],
          kind: 'threat',
          faint: true,
        },
      ]
    }
    return next
  }, [why, line, at, solved, skipped, playedArrow])

  // Think is its own view: it has its own board, bar and panel, and leaving it comes back here.
  if (mode === 'think') {
    return (
      <FixThink
        mistake={mistake}
        engine={engine}
        onDone={() => {
          setMode('solve')
        }}
      />
    )
  }

  const mover = sideName(toMove)
  const counter = at === 0 ? 'Before your move' : `Move ${String(at)}/${String(lastStep)}`

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-2 sm:gap-4 sm:p-4 lg:p-6">
      <PageHeader
        eyebrow="Mistake"
        title={skipped ? 'You skipped this one' : `You played ${moveLabel(fen, playedSan)}`}
        description={title}
        actions={
          <Button variant="ghost" size="sm" onClick={onExit}>
            Back to Mistakes
          </Button>
        }
      />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex justify-center" aria-label="Mistake board">
          <div className="w-full max-w-[min(100%,calc(100dvh-220px))] lg:max-w-[min(100%,70vh)]">
            <div className="flex gap-2 sm:gap-2.5">
              <EvalBar
                score={why ? (refutation.refutation?.score ?? null) : null}
                sideToMove={toMove}
                orientation={color}
                hidden={!why || refutation.refutation === null}
              />
              <div className="min-w-0 flex-1 overflow-hidden rounded-xl ring-1 ring-border">
                <Board
                  fen={stepFen}
                  orientation={color}
                  movable={!why && solved === null ? color : 'none'}
                  legalMoves={legalMap}
                  isPromotion={(from, to) =>
                    legal.some((m) => m.from === from && m.to === to && m.promotion !== undefined)
                  }
                  onMove={onMove}
                  shapes={shapes}
                  coordinates
                  pieceSet={pieceSet}
                  label="Mistake board"
                  {...(feedback === null ? {} : { announcement: feedback })}
                />
              </div>
            </div>
            <div className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-2 pl-6 text-[13px] text-muted-foreground sm:pl-7">
              {why ? (
                <>
                  <span
                    className="inline-flex gap-1"
                    role="group"
                    aria-label="Step through the line"
                  >
                    <StepButton
                      label="Start of line"
                      disabled={line === null || at === 0}
                      onClick={() => {
                        setStep(0)
                      }}
                    >
                      <ChevronsLeft aria-hidden="true" />
                    </StepButton>
                    <StepButton
                      label="Previous move"
                      disabled={line === null || at === 0}
                      onClick={() => {
                        setStep(Math.max(0, at - 1))
                      }}
                    >
                      <ChevronLeft aria-hidden="true" />
                    </StepButton>
                    <StepButton
                      label="Next move"
                      disabled={line === null || at >= lastStep}
                      onClick={() => {
                        setStep(Math.min(lastStep, at + 1))
                      }}
                    >
                      <ChevronRight aria-hidden="true" />
                    </StepButton>
                    <StepButton
                      label="End of line"
                      disabled={line === null || at >= lastStep}
                      onClick={() => {
                        setStep(lastStep)
                      }}
                    >
                      <ChevronsRight aria-hidden="true" />
                    </StepButton>
                  </span>
                  <span className="font-mono" aria-live="polite">
                    {line === null ? 'Asking the engine…' : counter}
                  </span>
                </>
              ) : (
                <span>
                  <b className="font-semibold text-foreground">{mover} to move.</b>{' '}
                  {skipped ? 'Find the better move.' : 'The faded arrow is what you played.'}
                </span>
              )}
            </div>
          </div>
        </section>

        <div className={cn(SIDE_CLASS, 'flex flex-col gap-3')}>
          {why ? (
            <WhyCard
              mistake={mistake}
              status={refutation.status}
              error={refutation.error}
              line={line}
              evalText={refutation.refutation?.evalText ?? null}
              at={at}
              onPick={setStep}
              onRetry={() => {
                setAttempt((n) => n + 1)
              }}
              onExit={leaveWhy}
            />
          ) : (
            <>
              <div
                role="status"
                className={cn(
                  'rounded-lg border bg-muted/50 px-4 py-3.5 text-sm',
                  solved !== null && 'border-q-best/50',
                  solved === null && feedback !== null && 'border-q-mistake/50',
                )}
              >
                {solved !== null ? (
                  <p>
                    <b className="text-q-best">Fixed.</b> {solved.san ?? mistake.bestSan} is the
                    move this position was asking for. It comes back later so it sticks.
                  </p>
                ) : feedback !== null ? (
                  <p>
                    <b className="text-q-mistake">Not that one.</b> {feedback}
                  </p>
                ) : (
                  <p>
                    <b>
                      {skipped ? 'Find the better move.' : `Find a better move than ${playedSan}.`}
                    </b>{' '}
                    Play it on the board.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {solved !== null ? (
                  <>
                    <Button
                      className="min-h-11 sm:min-h-0"
                      onClick={() => {
                        setMode('think')
                      }}
                    >
                      <Lightbulb aria-hidden="true" />
                      Think it through
                    </Button>
                    {skipped ? null : (
                      <Button variant="outline" className="min-h-11 sm:min-h-0" onClick={enterWhy}>
                        Why {playedSan} fails
                      </Button>
                    )}
                    <Button variant="ghost" className="min-h-11 sm:min-h-0" onClick={onExit}>
                      Next mistake
                    </Button>
                  </>
                ) : (
                  <>
                    {skipped ? null : (
                      <Button variant="outline" className="min-h-11 sm:min-h-0" onClick={enterWhy}>
                        Why is {playedSan} bad?
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="min-h-11 sm:min-h-0"
                      onClick={() => {
                        setMode('think')
                      }}
                    >
                      <Lightbulb aria-hidden="true" />
                      Think instead
                    </Button>
                  </>
                )}
              </div>
              {mistake.explanation.length > 0 && solved !== null ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {mistake.explanation}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  readonly label: string
  readonly disabled: boolean
  readonly onClick: () => void
  readonly children: React.ReactNode
}) {
  return (
    <Button
      variant="outline"
      size="icon"
      className="size-11 sm:size-9"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

interface WhyCardProps {
  readonly mistake: MistakeEntry
  readonly status: 'off' | 'searching' | 'ready' | 'error'
  readonly error: string | null
  readonly line: readonly LinePosition[] | null
  readonly evalText: string | null
  readonly at: number
  readonly onPick: (step: number) => void
  readonly onRetry: () => void
  readonly onExit: () => void
}

function WhyCard({
  mistake,
  status,
  error,
  line,
  evalText,
  at,
  onPick,
  onRetry,
  onExit,
}: WhyCardProps) {
  const sans = line === null ? [] : line.slice(1).flatMap((p) => (p.san === null ? [] : [p.san]))
  const numbered = line === null ? [] : numberedLine(mistake.fen, sans)
  return (
    <section className="card min-w-0 overflow-hidden" aria-label={`Why ${mistake.playedSan} fails`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4.5 pt-4">
        <h2 className="m-0 text-[14.5px] font-semibold">Why {mistake.playedSan} fails</h2>
        {evalText === null ? null : (
          <span className="font-mono text-[12.5px] text-muted-foreground">{evalText}</span>
        )}
      </div>
      <div className="px-4.5 pt-3.5 pb-4.5">
        {status === 'searching' ? (
          <p className="text-sm text-muted-foreground" role="status">
            Asking the engine how it answers {mistake.playedSan}…
          </p>
        ) : status === 'error' ? (
          <div role="alert" className="space-y-2 text-sm">
            <p className="text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-y-1 font-mono text-[13.5px] leading-relaxed">
              {numbered.map((move, i) => (
                <span key={`${String(i)}-${move.san}`} className="inline-flex items-baseline">
                  {move.prefix === '' ? null : (
                    <span className="pl-1 text-faint">{move.prefix}</span>
                  )}
                  <button
                    type="button"
                    aria-current={at === i + 1}
                    onClick={() => {
                      onPick(i + 1)
                    }}
                    className={cn(
                      'min-h-7 rounded px-1.5 hover:bg-muted aria-current:bg-primary aria-current:text-primary-foreground',
                      i === 0 && at !== i + 1 && 'text-q-mistake',
                    )}
                  >
                    {move.san}
                  </button>
                </span>
              ))}
            </div>
            <p className="mt-3 text-[13.5px] text-muted-foreground">
              This is how the engine punishes your move. Step through it, then go back and find a
              better one.
            </p>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-t px-4.5 py-3.5">
        <Button className="min-h-11 sm:min-h-0" onClick={onExit}>
          Find a better move
        </Button>
      </div>
    </section>
  )
}

/** Think on the mistake's position; "Done" returns to the board. */
function FixThink({
  mistake,
  engine,
  onDone,
}: {
  readonly mistake: MistakeEntry
  readonly engine: Engine | undefined
  readonly onDone: () => void
}) {
  const { pieceSet } = useTheme()
  const think = useThink(mistake.fen, { engine, onExit: onDone })
  const { step: thinkStep } = think
  const title = mistake.originLabel ?? `Move ${String(mistake.moveNumber ?? 1)}`

  usePublishCoachContext({
    position: { fen: mistake.fen, orientation: mistake.yourColor },
    look: `Think · ${title}`,
    panel: { ctx: 'Think', ...thinkSageCopy(mistake.yourColor) },
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      const actions: Readonly<Record<string, 'first' | 'prev' | 'next' | 'last' | undefined>> = {
        ArrowLeft: 'prev',
        ArrowRight: 'next',
        Home: 'first',
        End: 'last',
      }
      const action = actions[event.key]
      if (action === undefined) return
      event.preventDefault()
      thinkStep(action)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [thinkStep])

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-2 sm:gap-4 sm:p-4 lg:p-6">
      <PageHeader
        eyebrow="Mistake"
        title="Think it through"
        description="List the moves you would play, guess how each ends, then check with the engine."
      />
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex justify-center" aria-label="Think board">
          <div className="w-full max-w-[min(100%,calc(100dvh-220px))] lg:max-w-[min(100%,70vh)]">
            <div className="flex gap-2 sm:gap-2.5">
              <EvalBar
                score={think.score}
                sideToMove={think.board.orientation}
                orientation={think.board.orientation}
                hidden={think.score === null}
              />
              <div className="min-w-0 flex-1 overflow-hidden rounded-xl ring-1 ring-border">
                <Board
                  {...think.board}
                  coordinates
                  pieceSet={pieceSet}
                  label="Mistake board, Think"
                />
              </div>
            </div>
            <div className="mt-1.5 pl-6 sm:pl-7">
              <ThinkBar think={think} />
            </div>
          </div>
        </section>
        <div className="min-w-0">
          <ThinkPanel think={think} />
        </div>
      </div>
    </div>
  )
}
