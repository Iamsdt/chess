import { Cpu, TrendingDown, TrendingUp, User } from 'lucide-react'

import { pieceImageUrl } from '@/board'
import { cn, type PieceSet } from '@/design'
import type { Color } from '@/domain'

import { formatClock, LOW_TIME_MS } from '../clock'

import type { SideMaterial } from '../material'

export type EvalTrend = 'up' | 'down' | 'flat'

export interface PlayerStripProps {
  readonly name: string
  readonly subtitle: string
  readonly isEngine: boolean
  /** `null` for an untimed game, where no clock is drawn at all. */
  readonly remainingMs: number | null
  readonly running: boolean
  readonly toMove: boolean
  /** The colour this side plays; the pieces it took are drawn in the other colour. */
  readonly color: Color
  readonly material: SideMaterial
  readonly pieceSet: PieceSet
  /**
   * This side's evaluation in pawns and where it is heading, or `null` to draw no eval
   * slot at all (evaluation hidden, or not this side's strip).
   */
  readonly evaluation?: { readonly pawns: number; readonly trend: EvalTrend } | null
}

const PIECE_NAME = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen' } as const

function capturedLabel(material: SideMaterial): string {
  if (material.captured.length === 0) return 'No captures'
  const counts = new Map<string, number>()
  for (const role of material.captured) {
    const name = PIECE_NAME[role]
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const list = [...counts].map(([name, n]) => `${String(n)} ${name}${n === 1 ? '' : 's'}`)
  const lead = material.lead > 0 ? `, up ${String(material.lead)}` : ''
  return `Captured ${list.join(', ')}${lead}`
}

/** The name/clock row above and below the board. One component so the two sides
 *  cannot drift apart, and so the low-time treatment is defined exactly once.
 *  Every slot has a fixed height (and the eval slot a fixed width), so captures and
 *  a changing evaluation never shift the board. */
export function PlayerStrip({
  name,
  subtitle,
  isEngine,
  remainingMs,
  running,
  toMove,
  color,
  material,
  pieceSet,
  evaluation = null,
}: PlayerStripProps) {
  const Icon = isEngine ? Cpu : User
  const low = remainingMs !== null && remainingMs <= LOW_TIME_MS
  const taken = color === 'white' ? 'b' : 'w'
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex h-5 min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold">{name}</span>
          <span
            className="flex h-4 min-w-0 items-center overflow-hidden"
            role="img"
            aria-label={capturedLabel(material)}
          >
            {material.captured.map((role, index) => (
              <img
                // Captures only ever grow or shrink at the end, so the index is stable.
                key={`${role}-${String(index)}`}
                src={pieceImageUrl(pieceSet, `${taken}${role}`)}
                alt=""
                draggable={false}
                className={cn(
                  'size-4 shrink-0',
                  index > 0 && material.captured[index - 1] === role ? '-ml-2' : 'ml-0.5',
                )}
              />
            ))}
            {material.lead > 0 ? (
              <span className="ml-1 text-xs font-semibold text-muted-foreground tabular-nums">
                +{material.lead}
              </span>
            ) : null}
          </span>
        </div>
        <div className={cn('text-xs', toMove ? 'text-success' : 'text-muted-foreground')}>
          {toMove ? 'To move' : subtitle}
        </div>
      </div>
      {evaluation === null ? null : <EvalSlot {...evaluation} />}
      {remainingMs === null ? null : (
        <output
          aria-label={`${name} clock`}
          className={cn(
            'rounded-lg px-3 py-1 font-mono text-lg tabular-nums',
            running ? 'bg-foreground text-background' : 'bg-muted text-foreground',
            low && 'bg-destructive text-white',
          )}
        >
          {formatClock(remainingMs)}
          {low ? <span className="sr-only"> — low on time</span> : null}
        </output>
      )}
    </div>
  )
}

function EvalSlot({ pawns, trend }: { readonly pawns: number; readonly trend: EvalTrend }) {
  const text = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
  const Arrow = trend === 'down' ? TrendingDown : TrendingUp
  const words = trend === 'up' ? ', getting better' : trend === 'down' ? ', getting worse' : ''
  return (
    <span
      role="img"
      aria-label={`Your evaluation ${text}${words}`}
      className={cn(
        'flex h-7 w-[4.5rem] shrink-0 items-center justify-end gap-1 rounded-lg px-2 font-mono text-sm tabular-nums',
        pawns > 0.3 ? 'text-success' : pawns < -0.3 ? 'text-q-mistake' : 'text-muted-foreground',
      )}
    >
      <Arrow
        aria-hidden="true"
        className={cn(
          'size-3.5 shrink-0',
          trend === 'flat' && 'invisible',
          trend === 'up' ? 'text-success' : 'text-q-mistake',
        )}
      />
      {text}
    </span>
  )
}
