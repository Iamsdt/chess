import { Link } from '@tanstack/react-router'
import {
  ArrowUpDown,
  FileText,
  Flag,
  Handshake,
  Library,
  Lightbulb,
  RotateCcw,
  Scale,
  Swords,
  TriangleAlert,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { Board } from '@/board'
import { detectOpening } from '@/chess'
import { usePublishCoachContext } from '@/coach/context/screen-context'
import {
  Badge,
  Button,
  Card,
  cn,
  CtaButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  SimpleTooltip,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useTheme,
} from '@/design'
import { emptyBoardShapes, START_FEN } from '@/domain'
import type { BoardShapes, Color, Square } from '@/domain'
import type { Engine } from '@/engine'
import { ThinkBar, ThinkPanel, thinkSageCopy, useThink } from '@/think'

import { describeGuardWarning } from './blunder-guard'
import { formatTimeControl, remainingAt } from './clock'
import { headline, TERMINATION_COPY } from './components/game-over-dialog'
import { MoveList } from './components/move-list'
import { PlayerStrip, type EvalTrend } from './components/player-strip'
import {
  buildLegalMoveMap,
  canTakeBack,
  checkedKingSquare,
  claimableDrawOf,
  isYourTurn,
  promotesOn,
} from './machine'
import { materialOf } from './material'
import { usePlayGame } from './use-play-game'

import type { PlayStorage } from './persistence'
import type { ReactNode } from 'react'

/**
 * `/play/game` — the board, ported from `prototype/play.html`.
 *
 * The screen is deliberately thin: whose turn it is, which moves are legal, what
 * the clocks read and whether the game is over are all selectors over the
 * reducer's state. The only decisions made here are about pixels and copy.
 */

export interface PlayGameScreenProps {
  readonly storage?: PlayStorage
  /** Injected by tests so Think can run against a fake engine with no worker. */
  readonly engine?: Engine | undefined
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function PlayGameScreen({ storage, engine }: PlayGameScreenProps = {}) {
  const controller = usePlayGame(storage === undefined ? {} : { storage })
  const { load, settings, nowMs, review, actions } = controller
  const { pieceSet } = useTheme()
  const [resignOpen, setResignOpen] = useState(false)
  const [flipped, setFlipped] = useState(false)
  // Think is a view over the live game, not a state of it: nothing here touches the
  // reducer, so the game, its clock and its autosave carry on exactly as they were.
  const [thinking, setThinking] = useState(false)
  // Checking a candidate with the engine is help, and the game says so for the rest of the
  // session. The saved game has no field for it yet, so this does not survive a reload.
  const [assisted, setAssisted] = useState(false)

  const state = load.status === 'ready' ? load.state : null
  const game = state?.game ?? null
  const canThink = state !== null && state.phase === 'playing' && isYourTurn(state)
  const exitThink = useCallback(() => {
    setThinking(false)
  }, [])
  const think = useThink(game?.fen ?? START_FEN, { engine, onExit: exitThink })
  const thinkActive = thinking && canThink
  const { exit: leaveThink, step: thinkStep, status: thinkStatus } = think

  // A flag, a resignation or a draw ends the game under Think: close it with the game.
  useEffect(() => {
    if (thinking && !canThink) leaveThink()
  }, [thinking, canThink, leaveThink])

  if (thinkStatus === 'checking' && !assisted) setAssisted(true)

  useEffect(() => {
    if (!thinkActive) return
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
  }, [thinkActive, thinkStep])

  // What Sage sees. During a live game it sees the board but no engine lines: the engine is
  // the opponent, so its analysis would be the answer.
  const sideYouPlay = state?.config.youPlay ?? 'white'
  usePublishCoachContext(
    state === null || game === null
      ? null
      : {
          position: { fen: game.fen, orientation: sideYouPlay },
          look: thinkActive ? 'Think · live game' : 'Live game',
          panel: thinkActive
            ? { ctx: 'Think', ...thinkSageCopy(sideYouPlay) }
            : {
                ctx: `Live game · you are ${sideYouPlay === 'white' ? 'White' : 'Black'}`,
                intro:
                  'I stay quiet while you play. On your turn, press Think to try moves on this board without playing them.',
                introNote: 'Checking candidates with the engine marks the game as assisted.',
                tries: ['What is my opponent threatening?', 'Which opening is this?'],
              },
        },
  )

  const legalMoves = useMemo(
    () => (game === null ? new Map<Square, readonly Square[]>() : buildLegalMoveMap(game)),
    [game],
  )
  const opening = useMemo(() => (game === null ? null : detectOpening(game)), [game])

  if (load.status === 'loading') {
    return (
      <Frame>
        <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
          Looking for a game in progress…
        </p>
      </Frame>
    )
  }

  if (load.status === 'error') {
    return (
      <Frame>
        <EmptyState
          className="mt-6"
          icon={Swords}
          title="That game could not be opened"
          description={load.message}
          action={
            <Button asChild>
              <Link to="/play">Set up a new game</Link>
            </Button>
          }
        />
      </Frame>
    )
  }

  if (state === null || game === null) {
    return (
      <Frame>
        <EmptyState
          className="mt-6"
          icon={Swords}
          title="No game in progress"
          description="Pick a level, a colour and a clock, and Stockfish will meet you at the board."
          action={
            <Button asChild>
              <Link to="/play">Set up a game</Link>
            </Button>
          }
        />
      </Frame>
    )
  }

  const you = state.config.youPlay
  const opponent = you === 'white' ? 'black' : 'white'
  const orientation = flipped ? opponent : you
  const yourTurn = isYourTurn(state)
  const claimable = claimableDrawOf(state)
  const lastMove = game.history[game.history.length - 1]
  const checkSquare = checkedKingSquare(game)

  /** One strip per colour, so flipping the board swaps who sits on top without
   *  the two strips drifting apart. */
  const material = materialOf(game.fen)
  const yourEval =
    state.config.showEvaluation && state.evalCp !== null && !thinkActive
      ? {
          pawns: (you === 'white' ? state.evalCp : -state.evalCp) / 100,
          trend: evalTrend(state.evalCp, state.prevEvalCp, you),
        }
      : null

  const strip = (side: typeof you) =>
    side === you ? (
      <PlayerStrip
        color={you}
        material={material[you]}
        pieceSet={pieceSet}
        evaluation={yourEval}
        name={state.config.yourName}
        subtitle="Your side"
        isEngine={false}
        remainingMs={state.clock.timed ? remainingAt(state.clock, you, nowMs) : null}
        running={state.clock.runningFor === you}
        toMove={yourTurn}
      />
    ) : (
      <PlayerStrip
        color={opponent}
        material={material[opponent]}
        pieceSet={pieceSet}
        name={`Stockfish ${String(state.config.opponentRating)}`}
        subtitle={`${state.config.personality} personality`}
        isEngine
        remainingMs={state.clock.timed ? remainingAt(state.clock, opponent, nowMs) : null}
        running={state.clock.runningFor === opponent}
        toMove={state.phase === 'playing' && !yourTurn}
      />
    )

  const shapes: BoardShapes = {
    ...emptyBoardShapes(),
    highlight:
      lastMove === undefined || !settings.board.highlightLastMove
        ? []
        : [lastMove.from, lastMove.to],
    check: checkSquare,
  }

  const announcement =
    state.phase === 'game-over'
      ? `Game over. ${state.result}.`
      : state.thinking
        ? 'Stockfish is thinking.'
        : lastMove === undefined
          ? ''
          : `${lastMove.color === you ? 'You played' : 'Stockfish played'} ${lastMove.san}.`

  const statusText =
    state.phase === 'game-over'
      ? 'Game over.'
      : state.thinking
        ? 'Stockfish is thinking…'
        : yourTurn
          ? 'Your move.'
          : 'Waiting for Stockfish.'

  // The page has no visible header (the breadcrumb names it), so the game's badges and
  // actions sit on top of the side column and the board gets the full height.
  const toolbar = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <Badge variant="outline" className="max-sm:hidden">
        {formatTimeControl(state.config.timeControl)}
      </Badge>
      {state.config.trainingWheels ? (
        <Badge variant="soft" className="max-md:hidden lg:max-2xl:hidden">
          Training wheels
        </Badge>
      ) : null}
      {assisted ? (
        <Badge variant="outline" className="border-q-mistake/50 text-q-mistake">
          Assisted
        </Badge>
      ) : null}
      <SimpleTooltip content="Flip board orientation">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Flip board"
          aria-pressed={flipped}
          onClick={() => {
            setFlipped((previous) => !previous)
          }}
        >
          <ArrowUpDown aria-hidden="true" />
          <span className="max-sm:hidden">Flip</span>
        </Button>
      </SimpleTooltip>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/play">Setup</Link>
      </Button>
      {/* Resign sits up here, away from the move buttons, so the side card stays short. */}
      {state.phase === 'playing' ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => {
            setResignOpen(true)
          }}
        >
          <Flag aria-hidden="true" />
          Resign
        </Button>
      ) : null}
    </div>
  )

  return (
    <Frame>
      <div className="grid gap-3 sm:gap-4 lg:max-h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_minmax(0,1fr)]">
        <div className="lg:col-start-2 lg:row-start-1">{toolbar}</div>
        <section
          className="flex min-h-0 justify-center lg:col-start-1 lg:row-span-2 lg:row-start-1"
          aria-label="Game board"
        >
          {/* Sized from the viewport height so board, both strips and the bar always fit. */}
          <div className="w-full max-w-[min(100%,calc(100dvh-200px))] space-y-2 lg:max-w-[min(100%,calc(100dvh-264px))]">
            {strip(orientation === you ? opponent : you)}
            <div className="overflow-hidden rounded-xl shadow-[0_18px_40px_-18px_rgba(30,40,30,.25)] ring-1 ring-border">
              {thinkActive ? (
                <Board
                  {...think.board}
                  orientation={orientation}
                  coordinates={settings.board.coordinates}
                  pieceSet={pieceSet}
                  label="Sparring board, Think"
                />
              ) : (
                <Board
                  fen={game.fen}
                  orientation={orientation}
                  movable={yourTurn ? you : 'none'}
                  legalMoves={legalMoves}
                  isPromotion={(from, to) => promotesOn(game, from, to)}
                  onMove={actions.play}
                  shapes={shapes}
                  coordinates={settings.board.coordinates}
                  animationSpeed={settings.board.animation}
                  pieceSet={pieceSet}
                  label="Sparring board"
                  announcement={announcement}
                />
              )}
            </div>
            {strip(orientation)}
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
              {thinkActive ? (
                <ThinkBar think={think} />
              ) : (
                <span aria-live="polite">
                  <b className="font-semibold text-foreground">{statusText}</b>
                </span>
              )}
            </div>
            {state.guardNote === null || state.phase !== 'playing' ? null : (
              <p
                role="status"
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-q-mistake/35 bg-q-mistake/10 px-3 py-2 text-[13px] text-muted-foreground"
              >
                <TriangleAlert aria-hidden className="size-4 shrink-0 text-q-mistake" />
                <span className="min-w-0 flex-1">{describeGuardWarning(state.guardNote)}</span>
                {canTakeBack(state) ? (
                  <button
                    type="button"
                    onClick={actions.takeback}
                    className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    Take back
                  </button>
                ) : null}
              </p>
            )}
            {state.error === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            )}
          </div>
        </section>

        {thinkActive ? (
          <div className="flex min-h-0 min-w-0 flex-col gap-2 lg:col-start-2 lg:row-start-2 lg:overflow-y-auto lg:[contain:size]">
            <ThinkPanel think={think} />
          </div>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-col gap-2 lg:col-start-2 lg:row-start-2 lg:min-h-64 lg:[contain:size]">
            <Card className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
              <Tabs defaultValue="moves" className="min-h-0 flex-1 gap-0">
                <div className="flex items-center gap-2 border-b px-3 py-2 sm:px-4">
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-sm font-semibold">
                      {opening?.name ?? 'Out of book'}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {opening?.eco ?? 'Your own game from here'}
                    </div>
                  </div>
                  <TabsList className="shrink-0">
                    <TabsTrigger value="moves">Moves</TabsTrigger>
                    <TabsTrigger value="options">Options</TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="moves" className="min-h-0 flex-1 overflow-auto p-2">
                  <MoveList moves={game.history} label="Moves played" />
                </TabsContent>
                <TabsContent value="options" className="min-h-0 flex-1 space-y-2 overflow-auto p-4">
                  <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                    Training wheels, the evaluation and take-backs are set before the game on the
                    setup screen, and stay fixed for the game so a decision cannot be changed after
                    seeing the position.
                  </p>
                  <dl className="space-y-1 text-xs">
                    <Row
                      term="Training wheels"
                      value={state.config.trainingWheels ? 'On' : 'Off'}
                    />
                    <Row
                      term="Evaluation"
                      value={state.config.showEvaluation ? 'Shown' : 'Hidden'}
                    />
                    <Row
                      term="Take-backs"
                      value={state.config.allowTakebacks ? 'Allowed' : 'Off'}
                    />
                    <Row term="Take-backs used" value={String(state.takebacks)} />
                  </dl>
                </TabsContent>
              </Tabs>

              {state.phase === 'game-over' ? (
                <div className="space-y-3 border-t bg-muted/20 p-3 sm:p-4" aria-label="Game result">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2
                        className={cn(
                          'text-base font-bold sm:text-lg',
                          headline(state.result, you) === 'You won'
                            ? 'text-reward'
                            : headline(state.result, you) === 'Stockfish won'
                              ? 'text-cta'
                              : 'text-foreground',
                        )}
                      >
                        {headline(state.result, you)}
                      </h2>
                      <span className="badge font-mono text-xs font-semibold">
                        {`${state.result} ${TERMINATION_COPY[state.termination]}`.trim()}
                      </span>
                    </div>
                    <p aria-live="polite" className="text-xs leading-relaxed text-muted-foreground">
                      {review.status === 'queued'
                        ? 'The full review is queued and will run in the background. Your mistakes go to the Mistake Bank when it finishes.'
                        : review.status === 'failed'
                          ? `${review.message} The game is saved, so you can start the review from your games list.`
                          : 'Saving the game…'}
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <CtaButton asChild className="min-h-[40px] w-full font-semibold">
                      <Link to="/play">
                        <RotateCcw className="mr-1.5 size-4" aria-hidden="true" />
                        New game
                      </Link>
                    </CtaButton>

                    <div className="grid grid-cols-2 gap-2">
                      {review.status === 'queued' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="min-h-[36px] text-xs sm:text-sm"
                        >
                          <Link to="/games/review" search={{ id: state.gameId }}>
                            <FileText className="mr-1.5 size-3.5" aria-hidden="true" />
                            Open review
                          </Link>
                        </Button>
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className={cn(
                          'min-h-[36px] text-xs sm:text-sm',
                          !(review.status === 'queued') && 'col-span-2',
                        )}
                      >
                        <Link to="/games">
                          <Library className="mr-1.5 size-3.5" aria-hidden="true" />
                          My games
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 border-t p-3">
                  <Button
                    className="min-h-11 w-full sm:min-h-9"
                    disabled={!canThink}
                    onClick={() => {
                      think.restart()
                      setThinking(true)
                    }}
                  >
                    <Lightbulb aria-hidden="true" />
                    Think
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!canTakeBack(state)}
                      onClick={actions.takeback}
                    >
                      <Undo2 aria-hidden="true" />
                      Take back
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={state.phase !== 'playing' || state.drawOffer === 'pending'}
                      onClick={actions.offerDraw}
                    >
                      <Handshake aria-hidden="true" />
                      {state.drawOffer === 'pending'
                        ? 'Draw offered'
                        : state.drawOffer === 'declined'
                          ? 'Draw declined'
                          : 'Offer draw'}
                    </Button>
                  </div>
                  {claimable === null ? null : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={actions.claimDraw}
                    >
                      <Scale aria-hidden="true" />
                      Claim the draw
                    </Button>
                  )}
                  {/* Read out only: the Offer draw button shows the same state, so nothing shifts. */}
                  <p aria-live="polite" className="sr-only">
                    {state.drawOffer === 'pending'
                      ? 'Draw offered. Stockfish is considering it.'
                      : state.drawOffer === 'declined'
                        ? 'Stockfish would rather play on.'
                        : ''}
                  </p>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>

      <Dialog open={resignOpen} onOpenChange={setResignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Resign this game?</DialogTitle>
            <DialogDescription>
              At this level most games turn on one move, so playing on is often worth it. The game
              is reviewed either way.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setResignOpen(false)
              }}
            >
              Keep playing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setResignOpen(false)
                actions.resign()
              }}
            >
              Resign and review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  )
}

function Row({ term, value }: { readonly term: string; readonly value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

/** The screen's one `<h1>`, kept for screen readers: the breadcrumb already names the page. */
/** A change of at least a third of a pawn, from your side, counts as a trend. */
const TREND_CP = 30

function evalTrend(nowCp: number, beforeCp: number | null, you: Color): EvalTrend {
  if (beforeCp === null) return 'flat'
  const delta = (nowCp - beforeCp) * (you === 'white' ? 1 : -1)
  return delta >= TREND_CP ? 'up' : delta <= -TREND_CP ? 'down' : 'flat'
}

function Frame({ children }: { readonly children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col p-2 sm:p-3 lg:h-full">
      <h1 className="sr-only">Sparring</h1>
      {children}
    </div>
  )
}
