import type { Color, EngineScore, Fen, San, Uci } from '@/domain'
import { oppositeColor } from '@/domain'
import {
  formatEval,
  linePositions,
  moveLabel,
  numberedLine,
  povCp,
  scoreBeforeMove,
  sideName,
  verdictOf,
  type LinePosition,
} from '@/think'

/**
 * How the engine punishes the move the learner played: their move, then the engine's best
 * reply line from the position after it.
 *
 * Built from the engine's own line and nothing else, so every number and move in the note
 * Sage posts is one the engine produced.
 */
export interface Refutation {
  /** Index 0 is the position before the move; index 1 is after it; the rest is the reply line. */
  readonly positions: readonly LinePosition[]
  readonly sans: readonly San[]
  /** The learner's move, scored from White's side: `−1.80`. */
  /** The same score, from the learner's side, for the eval bar. */
  readonly score: EngineScore
  readonly evalText: string
  readonly note: string
}

const NOTE_LINE_PLIES = 4

export interface RefutationInput {
  readonly fen: Fen
  readonly playedUci: Uci
  readonly mover: Color
  /** The engine's reply line, from the position after the learner's move. */
  readonly pv: readonly Uci[]
  /** The engine's score for that position, from the side to move there (the opponent). */
  readonly scoreAfter: EngineScore
}

export function buildRefutation({
  fen,
  playedUci,
  mover,
  pv,
  scoreAfter,
}: RefutationInput): Refutation | null {
  const positions = linePositions(fen, [playedUci, ...pv])
  const afterPlayed = positions[1]
  if (afterPlayed?.san == null) return null
  const sans = positions.slice(1).flatMap((p) => (p.san === null ? [] : [p.san]))

  const score = scoreBeforeMove(scoreAfter)
  const evalText = formatEval(score, mover)
  const verdict = verdictOf(povCp(score))
  const opponent = oppositeColor(mover)

  const reply = positions[2]
  const replyText =
    reply?.san == null
      ? `After ${moveLabel(fen, afterPlayed.san)}, the engine finds nothing more to play.`
      : `After ${moveLabel(fen, afterPlayed.san)}, ${sideName(opponent)} replies ${moveLabel(afterPlayed.fen, reply.san)}${replyDetail(reply.san)}.`
  const rest = sans.slice(1, 1 + NOTE_LINE_PLIES)
  const lineText =
    rest.length < 2
      ? ''
      : ` The engine’s line: ${numberedLine(afterPlayed.fen, rest)
          .map((m) => `${m.prefix}${m.san}`)
          .join(' ')}.`
  const note = `${replyText}${lineText} It rates ${moveLabel(fen, afterPlayed.san)} ${evalText}, ${verdict} for ${sideName(mover)}.`
  return { positions, sans, score, evalText, note }
}

function replyDetail(san: San): string {
  if (san.endsWith('#')) return ', which is checkmate'
  if (san.includes('x') && san.endsWith('+')) return ', taking a piece with check'
  if (san.includes('x')) return ', taking a piece'
  if (san.endsWith('+')) return ', giving check'
  return ''
}
