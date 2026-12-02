import { applyMove, createGame, type ChessGame } from '@/chess'
import type { Color, Fen } from '@/domain'

import type { LadderRung } from './ladder-rungs'

export interface LadderStep {
  readonly san: string
  /** "13." before White's move, "13…" before Black's first move of the line, else empty. */
  readonly number: string
  readonly fenAfter: Fen
  readonly from: string
  readonly to: string
}

export interface LadderLine {
  readonly start: Fen
  /** The line, then the target as the last step. */
  readonly steps: readonly LadderStep[]
  /** The position after the line: the one the answer is played in. */
  readonly afterLine: Fen
  readonly toMove: Color
}

/** Replays a rung on the rules engine. `null` means the content itself is broken. */
export function buildLadderLine(rung: LadderRung): LadderLine | null {
  const created = createGame(rung.fen)
  if (!created.ok) return null
  let game: ChessGame = created.value
  const steps: LadderStep[] = []
  for (const [index, san] of [...rung.line, rung.target].entries()) {
    const next = applyMove(game, san)
    if (!next.ok) return null
    const played = next.value.history.at(-1)
    if (played === undefined) return null
    const number =
      played.color === 'white'
        ? `${String(played.moveNumber)}.`
        : index === 0
          ? `${String(played.moveNumber)}…`
          : ''
    steps.push({
      san: played.san,
      number,
      fenAfter: played.fenAfter,
      from: played.from,
      to: played.to,
    })
    game = next.value
  }
  const afterLine = steps[rung.line.length - 1]?.fenAfter
  if (afterLine === undefined) return null
  const lineGame = createGame(afterLine)
  if (!lineGame.ok) return null
  return { start: rung.fen, steps, afterLine, toMove: lineGame.value.turn }
}
