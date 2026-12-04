import { Link, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Board } from '@/board'
import { usePublishCoachContext } from '@/coach/context/screen-context'
import { Button, cn, EmptyState, PageHeader, Skeleton, toast, useTheme } from '@/design'
import { emptyBoardShapes, type BoardShapes, type Color } from '@/domain'

import { buildLadderLine, type LadderLine } from './ladder-line'
import {
  climbedCount,
  deepestClimbed,
  isClimbed,
  isRungOpen,
  nextRung,
  useLadderRecords,
  type LadderRecords,
} from './ladder-records'
import { LADDER_DEPTHS, LADDER_RUNGS, type LadderRung } from './ladder-rungs'
import { useDrillRecords } from './use-drill-records'

import type { RecordsHandle } from './use-drill-records'

const sideName = (color: Color): string => (color === 'white' ? 'White' : 'Black')

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 p-3">
      <p className="label">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  )
}

function RungCard({
  rung,
  index,
  records,
}: {
  rung: LadderRung
  index: number
  records: LadderRecords
}) {
  const open = isRungOpen(records, index)
  const climbed = isClimbed(records, rung.id)
  const code = `CL-${String(index + 1).padStart(2, '0')}`
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-faint">{code}</span>
        <span className="badge">{climbed ? 'Climbed' : open ? 'Open' : 'Locked'}</span>
      </span>
      <span className="mt-2 block text-base font-semibold">{rung.title}</span>
      <span className="block text-sm text-muted-foreground">{rung.source}</span>
      <span className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {open ? `${String(rung.line.length)} moves to hold` : `Climb rung ${String(index)} first`}
        </span>
        <span>{open ? (climbed ? 'Again' : 'Start') : ''}</span>
      </span>
    </>
  )
  const base = 'card block min-h-11 p-4 text-left'
  if (!open) {
    return (
      <li>
        <div className={cn(base, 'opacity-60')} aria-disabled="true">
          {body}
        </div>
      </li>
    )
  }
  return (
    <li>
      <Link to="/drills/calc" search={{ rung: rung.id }} className={cn(base, 'hover:bg-muted/40')}>
        {body}
      </Link>
    </li>
  )
}

function LadderHub({ records }: { records: LadderRecords }) {
  usePublishCoachContext(null)
  const climbed = climbedCount(records)
  const next = nextRung(records)
  return (
    <div className="page">
      <PageHeader
        title="Calculation ladder"
        description="Read a line, keep the board in your head, then play the next move on a board that hasn’t moved."
        actions={
          <Button asChild variant="outline">
            <Link to="/puzzles">All drills</Link>
          </Button>
        }
      />
      <div className="card mt-6 grid grid-cols-3 gap-2 p-3 sm:gap-3 sm:p-4">
        <Stat
          label="Climbed"
          value={`${String(climbed)}/${String(LADDER_RUNGS.length)}`}
          note="Rungs"
        />
        <Stat label="Deepest" value={String(deepestClimbed(records))} note="Moves held" />
        <Stat
          label="Next"
          value={next === undefined ? 'All done' : `Rung ${String(LADDER_RUNGS.indexOf(next) + 1)}`}
          note={next === undefined ? 'Try them again' : `${String(next.depth)} moves deep`}
        />
      </div>
      {LADDER_DEPTHS.map((depth) => {
        const group = LADDER_RUNGS.map((rung, index) => ({ rung, index })).filter(
          (entry) => entry.rung.depth === depth,
        )
        return (
          <section key={depth} className="mt-7" aria-labelledby={`depth-${String(depth)}`}>
            <div className="flex items-baseline justify-between">
              <h2 id={`depth-${String(depth)}`} className="text-base font-semibold">
                {depth} moves deep
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {group.filter((entry) => isClimbed(records, entry.rung.id)).length}/{group.length}
              </span>
            </div>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.map(({ rung, index }) => (
                <RungCard key={rung.id} rung={rung} index={index} records={records} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

type Phase = 'read' | 'shown' | 'recorded'

interface RungViewProps {
  readonly rung: LadderRung
  readonly index: number
  readonly line: LadderLine
  readonly records: RecordsHandle<LadderRecords>
}

function RungView({ rung, index, line, records }: RungViewProps) {
  const port = useLadderRecords()
  const { pieceSet } = useTheme()
  const [phase, setPhase] = useState<Phase>('read')
  const [ply, setPly] = useState(0)
  const [saving, setSaving] = useState(false)
  const last = line.steps.length
  const fen =
    phase === 'read' || ply === 0 ? line.start : (line.steps[ply - 1]?.fenAfter ?? line.start)
  const next = LADDER_RUNGS[index + 1]
  const orientation = line.toMove

  usePublishCoachContext({
    position: { fen, orientation },
    look: `Calculation ladder · rung ${String(index + 1)} of ${String(LADDER_RUNGS.length)}`,
  })

  const shapes = useMemo<BoardShapes>(() => {
    const shapes = emptyBoardShapes()
    const step = phase === 'read' || ply === 0 ? undefined : line.steps[ply - 1]
    if (step !== undefined) {
      shapes.highlight = [step.from, step.to] as BoardShapes['highlight']
    }
    return shapes
  }, [line, phase, ply])

  const show = () => {
    setPhase('shown')
    setPly(last)
  }

  const answer = (saw: boolean) => {
    setSaving(true)
    void port.record(rung.id, saw).then((result) => {
      setSaving(false)
      if (result.ok) {
        records.adopt(result.value)
        setPhase('recorded')
      } else {
        toast('Your answer could not be saved')
      }
    })
  }

  const replay = () => {
    setPhase('read')
    setPly(0)
  }

  const answerStep = line.steps[last - 1]
  const tokens = line.steps.slice(0, -1)

  return (
    <div className="page">
      <PageHeader
        eyebrow={`Rung ${String(index + 1)} · ${String(rung.depth)} moves deep`}
        title={rung.title}
        description={rung.source}
        actions={
          <Button asChild variant="outline">
            <Link to="/drills/calc">All rungs</Link>
          </Button>
        }
      />
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="mx-auto w-full max-w-[620px] min-w-0">
          <div className="overflow-hidden rounded-xl ring-1 ring-border">
            <Board
              fen={fen}
              orientation={orientation}
              movable="none"
              shapes={shapes}
              coordinates
              pieceSet={pieceSet}
              label={phase === 'read' ? 'Ladder board, start position' : 'Ladder board'}
              announcement={phase === 'read' ? '' : `Position after move ${String(ply)}`}
            />
          </div>
          <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
            {phase === 'read'
              ? `The board shows the start. Play the ${String(rung.line.length)} moves in your head.`
              : ply === 0
                ? 'Start position.'
                : `Move ${String(ply)} of ${String(last)}.`}
          </p>
        </div>

        <section className="card p-4" aria-label="The line">
          <p className="label">The line</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 font-mono text-[15px]">
            {tokens.map((step) => (
              <span key={`${step.number}${step.san}${step.fenAfter}`}>
                {step.number !== '' ? <span className="text-faint">{step.number} </span> : null}
                {step.san}
              </span>
            ))}
            {answerStep === undefined ? null : (
              <span>
                {answerStep.number !== '' ? (
                  <span className="text-faint">{answerStep.number} </span>
                ) : null}
                {phase === 'read' ? (
                  <span className="text-faint" aria-label="Hidden answer">
                    ?
                  </span>
                ) : (
                  <span className="font-semibold text-success">{answerStep.san}</span>
                )}
              </span>
            )}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            {phase === 'read'
              ? `After these moves it is ${sideName(line.toMove)} to move. Picture the board, then show the next move.`
              : 'Step through the line to check the picture you had.'}
          </p>

          {phase !== 'read' ? (
            <div
              className="mt-3 flex items-center gap-1"
              role="group"
              aria-label="Step through the line"
            >
              <Button
                variant="outline"
                size="icon"
                aria-label="Start of line"
                onClick={() => {
                  setPly(0)
                }}
              >
                <ChevronsLeft aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous move"
                disabled={ply === 0}
                onClick={() => {
                  setPly((p) => Math.max(0, p - 1))
                }}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next move"
                disabled={ply === last}
                onClick={() => {
                  setPly((p) => Math.min(last, p + 1))
                }}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="End of line"
                onClick={() => {
                  setPly(last)
                }}
              >
                <ChevronsRight aria-hidden="true" />
              </Button>
            </div>
          ) : null}

          {phase !== 'read' ? (
            <p className="mt-4 text-sm">
              <span className="font-semibold">{answerStep?.san}.</span> {rung.why}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2">
            {phase === 'read' ? <Button onClick={show}>Show the next move</Button> : null}
            {phase === 'shown' ? (
              <>
                <p className="w-full text-sm font-medium">Did you see it before it was shown?</p>
                <Button
                  disabled={saving}
                  onClick={() => {
                    answer(true)
                  }}
                >
                  Yes, I saw it
                </Button>
                <Button
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    answer(false)
                  }}
                >
                  Not yet
                </Button>
              </>
            ) : null}
            {phase === 'recorded' ? (
              <>
                {next !== undefined &&
                isRungOpen(
                  records.state.status === 'ready' ? records.state.records : {},
                  index + 1,
                ) ? (
                  <Button asChild>
                    <Link to="/drills/calc" search={{ rung: next.id }}>
                      Next rung
                    </Link>
                  </Button>
                ) : (
                  <Button asChild>
                    <Link to="/drills/calc">All rungs</Link>
                  </Button>
                )}
                <Button variant="outline" onClick={replay}>
                  Replay
                </Button>
              </>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}

function LoadingBody() {
  return (
    <div className="page" role="status" aria-label="Loading the ladder">
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="mt-6 h-64 rounded-xl" />
    </div>
  )
}

/**
 * The calculation ladder (`/drills/calc`).
 *
 * The board never moves while the learner reads: they hold the line in their head, ask for
 * the next move, then say honestly whether they saw it. Progress is exactly those answers,
 * stored in the browser database.
 */
export function LadderScreen() {
  const port = useLadderRecords()
  const records = useDrillRecords(port.read)
  const { rung: rungId } = useSearch({ strict: false })
  const index = rungId === undefined ? -1 : LADDER_RUNGS.findIndex((r) => r.id === rungId)
  const rung = LADDER_RUNGS[index]
  const line = useMemo(() => (rung === undefined ? null : buildLadderLine(rung)), [rung])

  if (records.state.status === 'loading') return <LoadingBody />
  if (records.state.status === 'error') {
    return (
      <div className="page">
        <EmptyState
          icon={TriangleAlert}
          title="The ladder could not be opened"
          description={records.state.message}
          action={
            <Button type="button" variant="outline" onClick={records.reload}>
              Try again
            </Button>
          }
        />
      </div>
    )
  }
  if (rung === undefined || line === null || !isRungOpen(records.state.records, index)) {
    return <LadderHub records={records.state.records} />
  }
  return <RungView key={rung.id} rung={rung} index={index} line={line} records={records} />
}
