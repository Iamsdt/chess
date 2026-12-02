import { Info, Lightbulb, X } from 'lucide-react'
import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { ChatPanelContext } from '@/app/shell/shell-contexts'
import { Button, cn } from '@/design'

import {
  BAD_CP,
  CANDIDATE_LETTERS,
  canCheck,
  engineBest,
  formatEval,
  formatThreshold,
  GOOD_CP,
  MAX_CANDIDATES,
  missedBest,
  MULTI_PV_CAP,
  numberedLine,
  ordinal,
  pickReason,
  resultFor,
  sideName,
  verdictFor,
  VERDICTS,
  guessesRight,
  type Verdict,
} from './model'

import type { Think } from './use-think'

const HUES = ['var(--cand-a)', 'var(--cand-b)', 'var(--cand-c)', 'var(--cand-d)'] as const
const hue = (i: number): CSSProperties => ({ '--c': HUES[i] ?? HUES[3] }) as CSSProperties
const THRESHOLDS = `Good = ${formatThreshold(GOOD_CP)} or better for you · Bad = ${formatThreshold(BAD_CP)} or worse`
const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`

/** The coloured letter square shared by tiles, the line card, the bar and Sage's quotes. */
export function CandidateTag({
  index,
  className,
}: {
  readonly index: number
  readonly className?: string
}) {
  return (
    <span
      style={hue(index)}
      className={cn(
        'inline-grid size-5 shrink-0 place-items-center rounded-[5px] bg-(--c) font-mono text-[11px] leading-none font-semibold text-background',
        className,
      )}
    >
      {CANDIDATE_LETTERS[index] ?? '?'}
    </span>
  )
}

const TILE =
  'relative flex min-h-[96px] min-w-0 flex-col gap-1 overflow-hidden rounded-lg border bg-frame px-3 pt-3 pb-2.5 text-left before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-(--c,var(--border))'

function Card({
  children,
  className,
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  return <section className={cn('card min-w-0 overflow-hidden', className)}>{children}</section>
}

function CardHead({ title, aside }: { readonly title: ReactNode; readonly aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
      <h2 className="m-0 text-[14.5px] font-semibold">{title}</h2>
      {aside === undefined ? null : (
        <span className="flex items-center gap-2.5 text-[12.5px] text-muted-foreground">
          {aside}
        </span>
      )}
    </div>
  )
}

const SEG_BUTTON =
  'h-11 min-w-0 flex-1 rounded-[4px] px-0.5 text-center text-[11.5px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-[0_0_0_1px_var(--input),0_1px_2px_rgba(0,0,0,.12)] sm:h-7'

function PredictSeg({
  san,
  value,
  onChange,
  flagged,
}: {
  readonly san: string
  readonly value: Verdict | null
  readonly onChange: (v: Verdict) => void
  /** Ring the control when the user tried to check before guessing. */
  readonly flagged?: boolean
}) {
  return (
    <span
      role="group"
      aria-label={`How does ${san} end?`}
      title={THRESHOLDS}
      className={cn(
        'mt-auto flex w-full gap-0.5 rounded-md border bg-muted p-0.5',
        flagged === true && 'border-q-mistake ring-2 ring-q-mistake/40',
      )}
    >
      {VERDICTS.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          className={SEG_BUTTON}
          onClick={() => {
            onChange(v)
          }}
        >
          {cap(v)}
        </button>
      ))}
    </span>
  )
}

function ThinkLabel() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-foreground">
      <Lightbulb className="size-3.5" aria-hidden="true" />
      Think
    </span>
  )
}

export interface ThinkPanelProps {
  readonly think: Think
  /** "Back to game" on a board where a game goes on. */
  readonly exitLabel?: string | undefined
}

/**
 * The column that replaces a board screen's side panel while Think is on: candidate
 * tiles to guess, then the reveal and the line card.
 */
export function ThinkPanel({ think, exitLabel = 'Done' }: ThinkPanelProps) {
  const chat = useContext(ChatPanelContext)
  const stage = think.state?.stage
  const opened = useRef(false)

  // Sage's notes arrive on reveal; where Sage is docked, make sure its column is open.
  useEffect(() => {
    if (stage !== 'reveal') {
      opened.current = false
      return
    }
    if (opened.current || chat === null || chat.isOverlay || chat.isOpen) return
    opened.current = true
    chat.open()
  }, [stage, chat])

  const state = think.state
  if (state === null) {
    return (
      <Card>
        <CardHead title={<ThinkLabel />} />
        <p className="px-4.5 py-4 text-sm text-muted-foreground">
          This position is not legal, so there is nothing to think about.
        </p>
      </Card>
    )
  }

  const exit = think.canExit ? (
    <Button variant="ghost" size="sm" className="max-sm:h-11" onClick={think.exit}>
      {exitLabel}
    </Button>
  ) : null

  if (think.legalCount === 0) {
    return (
      <Card>
        <CardHead title={<ThinkLabel />} aside={exit ?? undefined} />
        <p className="px-4.5 py-4 text-sm text-muted-foreground">
          The game is over in this position: there are no moves to compare.
        </p>
      </Card>
    )
  }

  return state.stage === 'pick' ? (
    <PickView think={think} exit={exit} />
  ) : (
    <RevealView
      think={think}
      exit={exit}
      showNotesButton={chat?.isOverlay === true}
      onNotes={chat?.open}
    />
  )
}

function PickView({ think, exit }: { readonly think: Think; readonly exit: ReactNode }) {
  const [nudged, setNudged] = useState(false)
  const state = think.state
  if (state === null) return null
  const checking = think.status === 'checking'
  const ready = canCheck(state)
  const side = sideName(state.color)
  // Pressed before every line has a guess: point at the lines still missing one.
  const flagMissing = nudged && !ready && state.candidates.length > 0
  return (
    <div className="grid min-w-0 gap-2">
      <Card>
        <CardHead
          title={<ThinkLabel />}
          aside={
            <>
              <span
                role="img"
                aria-label={THRESHOLDS}
                title={THRESHOLDS}
                className="inline-flex text-faint"
              >
                <Info className="size-3.5" aria-hidden="true" />
              </span>
              {exit}
            </>
          }
        />
        <div className="grid grid-cols-2 gap-2 px-4 pt-3 pb-3.5">
          {Array.from({ length: MAX_CANDIDATES }, (_, i) => {
            const c = state.candidates[i]
            if (c === undefined) {
              return (
                <div
                  key={`empty-${String(i)}`}
                  className="grid min-h-[96px] place-items-center rounded-lg border p-3 text-center text-[12.5px] text-faint"
                >
                  {i === state.candidates.length ? 'Play a move on the board' : 'Empty slot'}
                </div>
              )
            }
            return (
              <div key={c.uci} className={TILE} style={hue(i)} data-testid="think-tile">
                <div className="flex items-center gap-2">
                  <CandidateTag index={i} />
                  <span className="font-mono text-[15px] font-semibold">{c.san}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${c.san}`}
                    disabled={checking}
                    className="ml-auto grid size-9 place-items-center rounded-md text-faint hover:bg-accent hover:text-foreground disabled:opacity-50 sm:size-6.5"
                    onClick={() => {
                      think.remove(i)
                    }}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="text-[12.5px] text-muted-foreground">Ends for {side}:</div>
                <PredictSeg
                  san={c.san}
                  value={c.pred}
                  flagged={flagMissing && c.pred === null}
                  onChange={(v) => {
                    think.predict(i, v)
                  }}
                />
              </div>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 border-t px-4 py-3">
          {checking ? (
            <Button variant="outline" className="max-sm:h-11" onClick={think.cancel}>
              Cancel
            </Button>
          ) : (
            // Not `disabled` while lines lack a guess: a dead button reads as broken, so a
            // press instead points at what is missing.
            <Button
              className={cn('max-sm:h-11', !ready && 'opacity-60')}
              disabled={state.candidates.length === 0}
              aria-disabled={!ready}
              onClick={() => {
                if (ready) think.check()
                else setNudged(true)
              }}
            >
              Check with engine
            </Button>
          )}
          <span
            className={cn(
              'min-w-0 flex-1 text-[12.5px] text-muted-foreground',
              flagMissing && 'font-medium text-q-mistake',
            )}
            aria-live="polite"
          >
            {checking ? (
              <span className="font-mono tabular-nums">
                {think.progress === null || think.progress.depth === 0
                  ? 'Starting the engine…'
                  : `Checking… depth ${String(think.progress.depth)}/${String(think.progress.target)}`}
              </span>
            ) : flagMissing ? (
              'Pick Good, Equal or Bad on each line first.'
            ) : (
              pickReason(state)
            )}
          </span>
        </div>
        {think.status === 'error' && think.error !== null ? (
          <p
            role="alert"
            className="mx-4.5 mb-4 rounded-lg border bg-muted px-3.5 py-3 text-[13px] text-muted-foreground"
          >
            {think.error}
          </p>
        ) : null}
      </Card>
    </div>
  )
}

function RevealView({
  think,
  exit,
  showNotesButton,
  onNotes,
}: {
  readonly think: Think
  readonly exit: ReactNode
  readonly showNotesButton: boolean
  readonly onNotes: (() => void) | undefined
}) {
  const state = think.state
  const results = state?.results
  if (state === null || results == null) return null
  const best = engineBest(state)
  const missed = missedBest(state)
  const { right, total } = guessesRight(state)
  const selected = state.candidates[state.selected]
  const selectedResult = selected === undefined ? undefined : resultFor(state, selected.uci)
  const canCompare = missed && state.candidates.length < MAX_CANDIDATES
  const lineSans = think.line.slice(1).flatMap((p) => (p.san === null ? [] : [p.san]))
  const checked = Math.min(results.total, MULTI_PV_CAP)

  return (
    <div className="grid min-w-0 gap-2">
      <Card>
        <CardHead
          title={<ThinkLabel />}
          aside={
            <>
              <span>
                Guesses right{' '}
                <b className="font-mono font-semibold text-foreground tabular-nums">
                  {right}/{total}
                </b>
              </span>
              {exit}
            </>
          }
        />
        <div className="px-4 pt-3 pb-3.5">
          <div className="grid grid-cols-2 gap-2">
            {state.candidates.map((c, i) => {
              const result = resultFor(state, c.uci)
              const verdict = verdictFor(state, c)
              const isSelected = i === state.selected
              return (
                <button
                  key={c.uci}
                  type="button"
                  aria-pressed={isSelected}
                  style={hue(i)}
                  data-testid="think-tile"
                  className={cn(
                    TILE,
                    'cursor-pointer outline-none hover:border-input focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected && 'border-(--c) bg-[color-mix(in_srgb,var(--c)_7%,var(--frame))]',
                  )}
                  onClick={() => {
                    think.select(i)
                  }}
                >
                  <span className="flex items-center gap-2">
                    <CandidateTag index={i} />
                    <span className="font-mono text-[15px] font-semibold">{c.san}</span>
                  </span>
                  <span className="mt-0.5 font-mono text-[22px] leading-[1.1] font-medium tracking-tight tabular-nums">
                    {result === undefined ? '—' : formatEval(result.score, state.color)}
                  </span>
                  <span className="text-[12.5px] text-muted-foreground">
                    {verdict === null ? null : c.pred === null ? (
                      cap(verdict)
                    ) : c.pred === verdict ? (
                      <span className="font-medium text-q-best">✓ {cap(verdict)}</span>
                    ) : (
                      <span className="font-medium text-q-mistake">
                        ✗ {cap(verdict)}, you said {c.pred}
                      </span>
                    )}
                  </span>
                  <span className="text-[12.5px] text-muted-foreground">
                    {result?.rank == null
                      ? `Outside the top ${String(MULTI_PV_CAP)} of ${String(results.total)} moves`
                      : `${ordinal(result.rank)} of ${String(results.total)} moves`}
                  </span>
                </button>
              )
            })}
            {canCompare && best !== null ? (
              <button
                type="button"
                className={cn(
                  TILE,
                  'cursor-pointer border-dashed bg-transparent outline-none before:hidden hover:border-input focus-visible:ring-2 focus-visible:ring-ring',
                )}
                onClick={think.addBest}
              >
                <span className="text-[12.5px] text-muted-foreground">Engine’s first choice</span>
                <span className="font-mono text-[15px] font-semibold">{best.san}</span>
                <span className="mt-0.5 font-mono text-[22px] leading-[1.1] font-medium tracking-tight tabular-nums">
                  {formatEval(best.score, state.color)}
                </span>
                <span className="mt-auto text-[12.5px] font-semibold">
                  Compare as {CANDIDATE_LETTERS[state.candidates.length]} →
                </span>
              </button>
            ) : null}
          </div>
          {missed && !canCompare && best !== null ? (
            <p className="mt-2.5 rounded-lg border bg-muted px-3.5 py-3 text-[13px]">
              You didn’t list the engine’s first choice, <b className="font-mono">{best.san}</b>{' '}
              {formatEval(best.score, state.color)}.
            </p>
          ) : null}
        </div>
      </Card>

      {selected === undefined || selectedResult === undefined ? null : (
        <Card>
          <CardHead
            title={
              <span className="flex items-center gap-2">
                <CandidateTag index={state.selected} />
                Line after {selected.san}
              </span>
            }
          />
          <div className="px-4 pt-2 pb-3">
            <ol
              className="m-0 flex list-none flex-wrap gap-0.5 p-0 font-mono text-[13px] leading-[1.7]"
              aria-label={`Line after ${selected.san}`}
            >
              {numberedLine(state.fen, lineSans).map((m, j) => (
                <li key={`${String(j)}${m.san}`} className="flex">
                  {m.prefix === '' ? null : <span className="pl-1 text-faint">{m.prefix}</span>}
                  <button
                    type="button"
                    aria-current={state.ply === j + 1}
                    className="rounded-[4px] px-1.5 hover:bg-accent aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground max-sm:min-h-11"
                    onClick={() => {
                      think.step(j + 1)
                    }}
                  >
                    {m.san}
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t px-4 py-2.5">
            {showNotesButton && onNotes !== undefined ? (
              <Button size="sm" className="max-sm:h-11" onClick={onNotes}>
                Read Sage’s notes
              </Button>
            ) : null}
            <Button variant="outline" size="sm" className="max-sm:h-11" onClick={think.restart}>
              Start over
            </Button>
          </div>
        </Card>
      )}

      <p className="font-mono text-[11.5px] leading-normal text-faint">
        Stockfish · depth {results.depth} ·{' '}
        {checked === results.total
          ? `all ${String(results.total)} legal moves checked`
          : `top ${String(checked)} of ${String(results.total)} legal moves checked`}{' '}
        · live in this browser
      </p>
    </div>
  )
}

/** The strip under the board: whose move and how to add candidates, or the line stepper. */
export function ThinkBar({ think }: { readonly think: Think }) {
  const state = think.state
  if (state === null) return null
  if (state.stage === 'pick') {
    return (
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
        <span>
          <b className="font-semibold text-foreground">{sideName(state.color)} to move.</b> Click or
          drag to add a candidate. Nothing is played.
        </span>
        <span className="font-mono tabular-nums">
          {state.candidates.length}/{MAX_CANDIDATES}
        </span>
      </div>
    )
  }
  const last = Math.max(0, think.line.length - 1)
  const stepButton = (target: 'first' | 'prev' | 'next' | 'last', label: string, glyph: string) => (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={label}
      className="max-sm:h-11 max-sm:w-11"
      onClick={() => {
        think.step(target)
      }}
    >
      {glyph}
    </Button>
  )
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
      <span className="inline-flex gap-1">
        {stepButton('first', 'Start of line', '«')}
        {stepButton('prev', 'Previous move', '‹')}
        {stepButton('next', 'Next move', '›')}
        {stepButton('last', 'End of line', '»')}
      </span>
      <span className="flex items-center gap-2" aria-live="polite">
        <CandidateTag index={state.selected} />
        {state.ply === 0 ? (
          'Start position'
        ) : (
          <span>
            Move{' '}
            <span className="font-mono tabular-nums">
              {state.ply}/{last}
            </span>
          </span>
        )}
      </span>
    </div>
  )
}
